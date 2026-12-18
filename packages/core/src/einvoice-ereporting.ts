/**
 * Déclaration des ventes aux particuliers (e-reporting) par la plateforme agréée SUPER PDP
 * (lot 121, lot D, F-315, ADR 0505). Une fois l'entreprise reliée (lot B) et si le responsable a
 * choisi « MENAO, automatiquement », MENAO transmet chaque facture émise à un particulier (une
 * « vente ») et chaque encaissement ; SUPER PDP les regroupe et les déclare au fisc selon le
 * calendrier du régime de TVA.
 *
 * Fichier AUTONOME (aucun import) : il est aussi lu par les Edge Functions (Deno).
 *
 * TODO(legal) : catégorie des travaux (prestation de services, y compris fourniture et pose),
 * encaissements à déclarer selon le régime, franchise en base, code d'exigibilité et calendrier
 * exact par régime : à faire confirmer par l'expert-comptable.
 */

/** Obligation des petites et moyennes entreprises : rien n'est transmis pour une date antérieure. */
export const EREPORTING_START = "2027-09-01";

/** Qui déclare les ventes aux particuliers : MENAO, ou le comptable / un autre logiciel. */
export const EREPORTING_DECLARANTS = ["menao", "autre"] as const;
export type EReportingDeclarant = (typeof EREPORTING_DECLARANTS)[number];

/** Éléments envoyés au plus par appel à SUPER PDP, et par relève. */
export const EREPORTING_BATCH = 50;
export const EREPORTING_MAX_PER_SYNC = 200;
/** Un élément refusé par la plateforme est retenté au plus 5 fois, puis laissé à l'équipe. */
export const EREPORTING_MAX_ATTEMPTS = 5;

/** État d'un élément chez SUPER PDP (`ereporting_data_status`). */
export const EREPORTING_DATA_STATUSES = ["pending", "to_send", "sent", "error"] as const;
export type EReportingDataStatus = (typeof EREPORTING_DATA_STATUSES)[number];

/** État de la dernière déclaration au fisc, tel que le montre le bloc. */
export type EReportingDeclarationStatus = "envoyee" | "acceptee" | "refusee";

export type ArtisanVatRegime = "franchise" | "reel_simplifie" | "reel_normal";
type OperationCategory = "services" | "biens";
export type VatLine = { rateBp: number; baseHtCents: number; tvaCents: number };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * Date à partir de laquelle les ventes sont transmises : l'obligation, ou plus tard si MENAO n'est
 * déclarant que depuis (ce qui précède a été déclaré par un autre : pas de doublon). Une date de
 * départ avancée n'est acceptée que pour les essais (bac à sable).
 */
export function ereportingFrom(options: {
  since?: string | null;
  override?: string | null;
  sandbox?: boolean;
}): string {
  const start = options.sandbox && isDate(options.override) ? options.override : EREPORTING_START;
  const since = isDate(options.since) ? options.since : null;
  return since && since > start ? since : start;
}

/** La transmission a-t-elle commencé (date du jour à Paris, AAAA-MM-JJ) ? */
export function ereportingStarted(today: string, from: string): boolean {
  return isDate(today) && today >= from;
}

/** Régime de TVA au format de SUPER PDP ; null tant que l'artisan ne l'a pas confirmé. */
export function superPdpVatRegime(
  regime: ArtisanVatRegime | null | undefined,
  debits: boolean,
): { vat_regime: "monthly" | "simplified" | "vat_exemption"; has_vat_on_debits: boolean } | null {
  switch (regime) {
    case "franchise":
      return { vat_regime: "vat_exemption", has_vat_on_debits: false };
    case "reel_simplifie":
      return { vat_regime: "simplified", has_vat_on_debits: debits };
    case "reel_normal":
      // TODO(legal) : réel normal trimestriel (petite TVA annuelle) non distingué pour l'instant.
      return { vat_regime: "monthly", has_vat_on_debits: debits };
    default:
      return null;
  }
}

/** Catégorie de l'opération (norme AFNOR Z12-012, annexe A) : travaux = prestation de services. */
export function ereportingCategory(category: OperationCategory): "TPS1" | "TLB1" {
  return category === "biens" ? "TLB1" : "TPS1";
}

/**
 * Les encaissements sont-ils à transmettre ? Oui pour une prestation de services dont la TVA est
 * due à l'encaissement (le cas des travaux) ; non pour une livraison de biens, l'option sur les
 * débits, ou la franchise en base (pas de TVA). Miroir de `public.ereporting_items`.
 */
export function ereportingPaymentsRequired(
  regime: ArtisanVatRegime | null | undefined,
  debits: boolean,
): boolean {
  return (regime === "reel_simplifie" || regime === "reel_normal") && !debits;
}

/** Montant décimal attendu par SUPER PDP (« 1234.50 », « -12.00 ») depuis des centimes. */
export function decimalAmount(cents: number): string {
  const n = Math.trunc(cents);
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Taux en pourcentage (« 20.0 », « 5.5 », « 2.1 ») depuis des points de base. */
export function ratePercent(rateBp: number): string {
  const tenths = Math.round(rateBp / 10);
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

function cleanLines(lines: readonly VatLine[]): VatLine[] {
  return lines
    .filter(
      (l) =>
        Number.isSafeInteger(l.rateBp) &&
        l.rateBp >= 0 &&
        Number.isSafeInteger(l.baseHtCents) &&
        Number.isSafeInteger(l.tvaCents),
    )
    .sort((a, b) => b.rateBp - a.rateBp);
}

/**
 * Répartit un encaissement entre les taux de TVA de la facture, au prorata du TTC de chaque taux ;
 * la somme est exacte (le reste va aux plus grandes parts).
 */
export function splitByRate(
  amountCents: number,
  lines: readonly VatLine[],
): { rateBp: number; cents: number }[] {
  const parts = cleanLines(lines).map((l) => ({
    rateBp: l.rateBp,
    ttc: l.baseHtCents + l.tvaCents,
  }));
  const total = parts.reduce((s, p) => s + p.ttc, 0);
  if (!parts.length || total <= 0) return [];
  const sign = amountCents < 0 ? -1 : 1;
  const amount = Math.abs(Math.trunc(amountCents));
  const raw = parts.map((p) => {
    const exact = (amount * p.ttc) / total;
    return { rateBp: p.rateBp, cents: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = amount - raw.reduce((s, r) => s + r.cents, 0);
  for (const r of [...raw].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    r.cents += 1;
    left -= 1;
  }
  return raw.filter((r) => r.cents > 0).map((r) => ({ rateBp: r.rateBp, cents: sign * r.cents }));
}

export type EReportingItem = {
  externalId: string;
  kind: "transaction" | "payment";
  date: string;
  category: OperationCategory;
  lines: VatLine[];
  /** -1 pour un avoir ou un remboursement. */
  sign: 1 | -1;
  /** Encaissement seulement : montant TTC encaissé (toujours positif ; le signe porte le sens). */
  amountCents: number;
};

/** Une vente (facture ou avoir à un particulier), au format de `POST /v1.beta/b2c_transactions`. */
export function b2cTransactionPayload(item: EReportingItem, paymentsRequired: boolean) {
  const lines = cleanLines(item.lines);
  const ht = lines.reduce((s, l) => s + l.baseHtCents, 0) * item.sign;
  const tva = lines.reduce((s, l) => s + l.tvaCents, 0) * item.sign;
  return {
    external_id: item.externalId,
    date: item.date,
    currency: "EUR",
    category_code: ereportingCategory(item.category),
    role_code: "SE" as const,
    tax_exclusive_amount: decimalAmount(ht),
    tax_total: decimalAmount(tva),
    tax_subtotals: lines.map((l) => ({
      tax_percent: ratePercent(l.rateBp),
      taxable_amount: decimalAmount(l.baseHtCents * item.sign),
      tax_total: decimalAmount(l.tvaCents * item.sign),
    })),
    // TVA due à l'encaissement (UNTDID 2005, 72 = date du paiement) : TODO(legal) à confirmer.
    ...(paymentsRequired && item.category === "services" ? { tax_due_date_type_code: "72" } : {}),
  };
}

/** Un encaissement (ou un remboursement), au format de `POST /v1.beta/b2c_payments`. */
export function b2cPaymentPayload(item: EReportingItem) {
  return {
    external_id: item.externalId,
    date: item.date,
    subtotals: splitByRate(item.amountCents * item.sign, item.lines).map((p) => ({
      tax_percent: ratePercent(p.rateBp),
      amount: decimalAmount(p.cents),
      currency_code: "EUR",
    })),
  };
}

/** Élément lu depuis la base (`public.ereporting_items`), validé ; null s'il est incomplet. */
export function parseEReportingItem(row: unknown): EReportingItem | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const kind = r.kind === "transaction" || r.kind === "payment" ? r.kind : null;
  const id = typeof r.external_id === "string" && /^[a-z]{2,4}-[0-9a-f-]{36}$/.test(r.external_id);
  const lines = Array.isArray(r.lines)
    ? cleanLines(
        r.lines.map((l) => {
          const x = (l ?? {}) as Record<string, unknown>;
          return {
            rateBp: Number(x.rateBp),
            baseHtCents: Number(x.baseHtCents),
            tvaCents: Number(x.tvaCents),
          };
        }),
      )
    : [];
  const amount = Number(r.amount_cents);
  if (!kind || !id || !isDate(r.report_date) || !lines.length) return null;
  if (kind === "payment" && (!Number.isSafeInteger(amount) || amount <= 0)) return null;
  return {
    externalId: r.external_id as string,
    kind,
    date: r.report_date,
    category: r.category === "biens" ? "biens" : "services",
    lines,
    sign: Number(r.sign) === -1 ? -1 : 1,
    amountCents: kind === "payment" ? amount : 0,
  };
}

/** État d'une déclaration au fisc d'après ses événements (`ppf_ereporting_event`). */
export function ereportingDeclarationStatus(
  events: readonly { status_code?: string }[],
): EReportingDeclarationStatus | null {
  const codes = events.map((e) => e.status_code ?? "");
  if (codes.some((c) => c === "ppf:ereporting-rejected" || c === "ppf:ereporting-ack-error")) {
    return "refusee";
  }
  if (codes.some((c) => c === "ppf:ereporting-response-ok" || c === "ppf:ereporting-ack")) {
    return "acceptee";
  }
  if (codes.includes("ppf:ereporting")) return "envoyee";
  return null;
}

/** Mention sous une facture dans Argent (site et appli). */
export type InvoiceEReportingState =
  "declaree" | "transmise" | "a_transmettre" | "correction" | "pro";

/**
 * Ce que dit la mention : rien si MENAO ne déclare pas, avant la date de départ ou pour une
 * facture antérieure ; « Client pro » (lot E) ; sinon l'état de sa vente chez SUPER PDP.
 */
export function invoiceEReportingState(input: {
  declarant: EReportingDeclarant | null;
  from: string;
  today: string;
  issuedOn: string;
  isPro: boolean;
  status: EReportingDataStatus | "echec" | null;
}): InvoiceEReportingState | null {
  if (input.declarant !== "menao") return null;
  if (input.isPro) return "pro";
  if (!ereportingStarted(input.today, input.from) || input.issuedOn < input.from) return null;
  switch (input.status) {
    case "sent":
      return "declaree";
    case "pending":
    case "to_send":
      return "transmise";
    case "error":
    case "echec":
      return "correction";
    default:
      return "a_transmettre";
  }
}

/** Réponse de `my_invoice_ereporting()` : qui déclare, depuis quand, et l'état de chaque facture. */
export type InvoiceEReporting = {
  declarant: EReportingDeclarant | null;
  from: string;
  invoices: Record<string, { pro: boolean; status: EReportingDataStatus | "echec" | null }>;
  /**
   * Factures aux clients pros envoyées en facture électronique (lot E) : état de l'envoi et, pour
   * un refus ou un litige, le message du client. Les états sont lus par `invoiceElectronicMention`.
   */
  emissions: Record<string, { state: string; reason: string | null; note: string | null }>;
};

export function parseInvoiceEReporting(value: unknown): InvoiceEReporting | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const declarant = v.declarant === "menao" || v.declarant === "autre" ? v.declarant : null;
  const invoices: InvoiceEReporting["invoices"] = {};
  if (v.invoices && typeof v.invoices === "object" && !Array.isArray(v.invoices)) {
    for (const [id, raw] of Object.entries(v.invoices as Record<string, unknown>)) {
      const x = (raw ?? {}) as Record<string, unknown>;
      const status =
        x.status === "echec" || (EREPORTING_DATA_STATUSES as readonly unknown[]).includes(x.status)
          ? (x.status as EReportingDataStatus | "echec")
          : null;
      invoices[id] = { pro: x.pro === true, status };
    }
  }
  const emissions: InvoiceEReporting["emissions"] = {};
  if (v.emissions && typeof v.emissions === "object" && !Array.isArray(v.emissions)) {
    for (const [id, raw] of Object.entries(v.emissions as Record<string, unknown>)) {
      const x = (raw ?? {}) as Record<string, unknown>;
      if (typeof x.state !== "string") continue;
      emissions[id] = {
        state: x.state,
        reason: typeof x.reason === "string" ? x.reason : null,
        note: typeof x.note === "string" ? x.note : null,
      };
    }
  }
  return {
    declarant,
    from: ereportingFrom({ since: typeof v.since === "string" ? v.since : null }),
    invoices,
    emissions,
  };
}

/** Mention d'une facture de la liste ; null : rien à dire. */
export function invoiceEReportingMention(
  data: InvoiceEReporting | null | undefined,
  invoice: { id: string; issued_on: string },
  today: string,
): InvoiceEReportingState | null {
  if (!data) return null;
  const entry = data.invoices[invoice.id];
  return invoiceEReportingState({
    declarant: data.declarant,
    from: data.from,
    today,
    issuedOn: invoice.issued_on,
    isPro: entry?.pro === true,
    status: entry?.status ?? null,
  });
}
