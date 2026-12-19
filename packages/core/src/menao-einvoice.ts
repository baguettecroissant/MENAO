// Factures de MENAO lui-même en facture électronique (lot 123, lot F, F-319, ADR 0507).
// Stripe reste l'émetteur (numéro, TVA, PDF) ; MENAO relit chaque facture d'abonnement, de
// recharge ou chaque avoir Stripe, en garde une image figée, puis en fait une facture EN 16931
// (même construction que le lot E, `enInvoiceOf`) déposée par le compte SUPER PDP de Menao France.
// Logique pure : aucune dépendance réseau ni import (lu aussi par les Edge Functions) ; le
// document produit a la forme `EmissionDocument` du lot E.

/** Factures envoyées à chaque relève, au plus. */
export const MENAO_EINVOICE_MAX_PER_SYNC = 25;

/** Taux de TVA français connus (points de base), pour relire un taux depuis les montants. */
const FRENCH_RATES_BP = [2000, 1000, 850, 550, 210, 0] as const;

type VatPart = { rateBp: number; baseHtCents: number; tvaCents: number };

/** Ligne de facture (forme `EmissionLine` du lot E). */
type EmissionLine = {
  designation?: string | null;
  quantity_milli?: number | null;
  unit?: string | null;
  unit_price_ht_cents?: number | null;
  total_ht_cents?: number | null;
  vat_rate_bp?: number | null;
};

/** Image figée d'une facture ou d'un avoir Stripe, dans la mesure utile à la facture électronique. */
export type MenaoInvoiceSnapshot = {
  stripe_id: string;
  kind: "facture" | "avoir";
  numero: string;
  issued_on: string;
  paid_on: string | null;
  total_ht_cents: number;
  total_tva_cents: number;
  total_ttc_cents: number;
  vat_breakdown: VatPart[];
  lines: EmissionLine[];
  title: string;
  /** Avoir : facture Stripe d'origine (in_…). */
  credited_stripe_id: string | null;
  /** PDF de Stripe (lien hébergé), joint au Factur-X. */
  pdf_url: string | null;
  /** Client Stripe (cus_…), pour retrouver l'artisan. */
  customer: string | null;
};

/** Vendeur : Menao France (réglage `factures_menao_vendeur`, SIREN relu chez SUPER PDP). */
export type MenaoSeller = {
  raison_sociale?: string | null;
  siret?: string | null;
  tva_intracom?: string | null;
  adresse_ligne?: string | null;
  code_postal?: string | null;
  commune?: string | null;
};

/** Acheteur : l'entreprise de l'artisan. */
export type MenaoBuyer = {
  company?: string | null;
  siren?: string | null;
  vat_number?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  ville_nom?: string | null;
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown): number | null => (Number.isSafeInteger(v) ? (v as number) : null);
const str = (v: unknown, max = 200): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

/** Date de Paris (AAAA-MM-JJ) d'un horodatage Stripe (secondes). */
export function parisDateOfUnix(seconds: unknown): string | null {
  const s = int(seconds);
  if (s === null || s <= 0) return null;
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(s * 1000));
}

/** Taux relu depuis la TVA et sa base : le taux français le plus proche (20 % sur une base nulle). */
export function vatRateFromAmounts(taxCents: number, baseCents: number): number {
  if (baseCents === 0) return 2000;
  const raw = (taxCents * 10000) / baseCents;
  let best: number = FRENCH_RATES_BP[0];
  for (const rate of FRENCH_RATES_BP) {
    if (Math.abs(rate - raw) < Math.abs(best - raw)) best = rate;
  }
  return best;
}

/** Base et TVA d'une ligne Stripe : `taxes` (API récente) ou `tax_amounts` (ancien format). */
function lineTaxes(line: Obj): { base: number; tax: number } | null {
  const list = Array.isArray(line.taxes)
    ? line.taxes
    : Array.isArray(line.tax_amounts)
      ? line.tax_amounts
      : null;
  if (!list || list.length === 0) return null;
  let base = 0;
  let tax = 0;
  for (const t of list) {
    if (!isObj(t)) return null;
    const amount = int(t.amount);
    const taxable = int(t.taxable_amount);
    if (amount === null || taxable === null) return null;
    tax += amount;
    // Plusieurs taxes sur une même ligne portent la même base.
    base = Math.max(base, taxable);
  }
  return { base, tax };
}

function stripeLines(input: Obj): Obj[] {
  const lines = isObj(input.lines) && Array.isArray(input.lines.data) ? input.lines.data : [];
  return lines.filter(isObj);
}

/**
 * Lignes et TVA par taux. Chaque ligne porte sa base après remise (taxable_amount) quand Stripe
 * la donne ; sinon un seul taux, relu depuis les totaux de la facture.
 */
function linesAndBreakdown(
  input: Obj,
  totalHt: number,
  totalTva: number,
): { lines: EmissionLine[]; breakdown: VatPart[] } {
  const raw = stripeLines(input);
  const lines: EmissionLine[] = [];
  const byRate = new Map<number, VatPart>();
  let complete = raw.length > 0;
  for (const line of raw) {
    const taxes = lineTaxes(line);
    const amount = int(line.amount);
    if (!taxes || amount === null) {
      complete = false;
      break;
    }
    const rateBp = vatRateFromAmounts(taxes.tax, taxes.base);
    const quantity = int(line.quantity);
    lines.push({
      designation: str(line.description) ?? "Abonnement MENAO",
      quantity_milli: quantity && quantity > 0 ? quantity * 1000 : 1000,
      unit: "u",
      total_ht_cents: taxes.base,
      vat_rate_bp: rateBp,
      ...(quantity && quantity > 0 && taxes.base % quantity === 0
        ? { unit_price_ht_cents: taxes.base / quantity }
        : {}),
    });
    const part = byRate.get(rateBp) ?? { rateBp, baseHtCents: 0, tvaCents: 0 };
    part.baseHtCents += taxes.base;
    part.tvaCents += taxes.tax;
    byRate.set(rateBp, part);
  }
  if (complete) return { lines, breakdown: [...byRate.values()] };
  return {
    lines: [],
    breakdown: [
      { rateBp: vatRateFromAmounts(totalTva, totalHt), baseHtCents: totalHt, tvaCents: totalTva },
    ],
  };
}

/** Libellé de la facture : la première ligne, ou « Abonnement MENAO ». */
function titleOf(lines: EmissionLine[], kind: "facture" | "avoir"): string {
  if (kind === "avoir") return "Avoir MENAO";
  return str(lines[0]?.designation, 150) ?? "Abonnement MENAO";
}

/**
 * Image figée d'une facture Stripe finalisée (`invoice`) ou d'un avoir (`credit_note`) ; null si
 * l'objet n'en est pas un, n'a pas de numéro ou est brouillon / annulé.
 */
export function menaoInvoiceSnapshot(input: unknown): MenaoInvoiceSnapshot | null {
  if (!isObj(input) || typeof input.id !== "string") return null;
  const numero = str(input.number, 60);
  if (!numero) return null;
  const customer =
    typeof input.customer === "string"
      ? input.customer
      : isObj(input.customer) && typeof input.customer.id === "string"
        ? input.customer.id
        : null;

  if (input.object === "invoice") {
    if (input.status === "draft" || input.status === "void") return null;
    const transitions = isObj(input.status_transitions) ? input.status_transitions : {};
    const issued =
      parisDateOfUnix(transitions.finalized_at) ?? parisDateOfUnix(input.created) ?? null;
    const ttc = int(input.total);
    const ht = int(input.total_excluding_tax) ?? int(input.subtotal_excluding_tax);
    if (!issued || ttc === null || ht === null) return null;
    const tva = ttc - ht;
    const { lines, breakdown } = linesAndBreakdown(input, ht, tva);
    return {
      stripe_id: input.id,
      kind: "facture",
      numero,
      issued_on: issued,
      paid_on: input.status === "paid" ? parisDateOfUnix(transitions.paid_at) : null,
      total_ht_cents: ht,
      total_tva_cents: tva,
      total_ttc_cents: ttc,
      vat_breakdown: breakdown,
      lines,
      title: titleOf(lines, "facture"),
      credited_stripe_id: null,
      pdf_url: str(input.invoice_pdf, 2000),
      customer,
    };
  }

  if (input.object === "credit_note") {
    if (input.status === "void") return null;
    const issued = parisDateOfUnix(input.created);
    const ttc = int(input.total);
    const ht = int(input.total_excluding_tax) ?? int(input.subtotal_excluding_tax);
    if (!issued || ttc === null || ht === null) return null;
    const tva = ttc - ht;
    const { lines, breakdown } = linesAndBreakdown(input, ht, tva);
    const invoice =
      typeof input.invoice === "string"
        ? input.invoice
        : isObj(input.invoice) && typeof input.invoice.id === "string"
          ? input.invoice.id
          : null;
    return {
      stripe_id: input.id,
      kind: "avoir",
      numero,
      issued_on: issued,
      paid_on: null,
      total_ht_cents: ht,
      total_tva_cents: tva,
      total_ttc_cents: ttc,
      vat_breakdown: breakdown,
      lines,
      title: titleOf(lines, "avoir"),
      credited_stripe_id: invoice,
      pdf_url: str(input.pdf, 2000),
      customer,
    };
  }
  return null;
}

/** Facture Stripe à laisser de côté : rien à facturer (brouillon, montant négatif). */
export function menaoInvoiceSkipped(snapshot: MenaoInvoiceSnapshot): boolean {
  return snapshot.total_ttc_cents < 0 || snapshot.total_ht_cents < 0;
}

/**
 * Numéro de TVA intracommunautaire français déduit du SIREN (même calcul que `frenchVatNumber`
 * de `siret.ts`, recopié : ce fichier reste sans import pour les fonctions Deno). Null si invalide.
 */
function vatNumberOf(siren: string | null | undefined): string | null {
  const s = (siren ?? "").replace(/\s/g, "");
  if (!/^[0-9]{9}$/.test(s)) return null;
  const key = (12 + 3 * (Number(s) % 97)) % 97;
  return `FR${String(key).padStart(2, "0")}${s}`;
}

/**
 * Document d'émission (forme du lot E) : Menao France vend, l'entreprise de l'artisan achète.
 * Prestations de services, TVA facturée (Menao France est assujettie).
 */
export function menaoEmissionDocument(
  snapshot: MenaoInvoiceSnapshot,
  seller: MenaoSeller & { siren: string },
  buyer: MenaoBuyer,
  credited?: { numero: string; issued_on: string } | null,
) {
  const siret = (seller.siret ?? "").replace(/\s/g, "");
  return {
    invoice: {
      numero: snapshot.numero,
      kind: snapshot.kind,
      issued_on: snapshot.issued_on,
      paid_on: snapshot.paid_on,
      due_on: snapshot.issued_on,
      total_ht_cents: snapshot.total_ht_cents,
      total_tva_cents: snapshot.total_tva_cents,
      total_ttc_cents: snapshot.total_ttc_cents,
      vat_breakdown: snapshot.vat_breakdown,
      title: snapshot.title,
      reason: snapshot.kind === "avoir" ? "remboursement ou geste commercial" : null,
      credited: credited ?? null,
      operation_category: "services",
    },
    issuer: {
      raison_sociale: seller.raison_sociale ?? null,
      // SIRET seulement s'il appartient bien à l'entreprise de la plateforme.
      siret: siret.startsWith(seller.siren) && /^[0-9]{14}$/.test(siret) ? siret : seller.siren,
      // Obligatoire dès qu'une ligne porte de la TVA (règle BR-S-02) : celui du réglage, sinon
      // celui qui découle du SIREN du compte SUPER PDP.
      tva_intracom: seller.tva_intracom?.trim() || vatNumberOf(seller.siren),
      assujetti_tva: true,
      tva_sur_debits: false,
      adresse_ligne: seller.adresse_ligne ?? null,
      code_postal: seller.code_postal ?? null,
      commune: seller.commune ?? null,
    },
    client: {
      company: buyer.company ?? null,
      siren: buyer.siren ?? null,
      vat_number: buyer.vat_number ?? null,
      adresse: buyer.adresse ?? null,
      code_postal: buyer.code_postal ?? null,
      ville_nom: buyer.ville_nom ?? null,
    },
    lines: snapshot.lines,
  };
}

/** Identifiant chez SUPER PDP (idempotence) : une facture Stripe ne part qu'une fois. */
export function menaoExternalId(stripeId: string): string {
  return `menao-${stripeId}`;
}

/** Facture reçue d'un fournisseur : « Prise en charge » renvoyée seule, sauf refus par l'équipe. */
export const MENAO_RECEIVED_REFUSAL_REASONS = [
  "prix",
  "deja_payee",
  "pas_pour_nous",
  "doublon",
  "autre",
] as const;
export type MenaoRefusalReason = (typeof MENAO_RECEIVED_REFUSAL_REASONS)[number];

/** Mois (AAAA-MM) valide pour l'export, ou null. */
export function exportMonth(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return value;
}

/** Montant en euros pour le CSV du comptable (« 1234,56 »). */
function csvAmount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

function csvCell(value: string): string {
  return /[;"\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export type MenaoExportRow = {
  direction: "envoyee" | "recue";
  numero: string;
  issued_on: string;
  party: string;
  siren: string | null;
  avoir: boolean;
  total_ht_cents: number | null;
  total_tva_cents: number | null;
  total_ttc_cents: number;
  state: string;
};

/** Export du mois pour le comptable (CSV, séparateur « ; », montants signés). */
export function menaoExportCsv(rows: MenaoExportRow[]): string {
  const head = [
    "Sens",
    "Date",
    "Numéro",
    "Client ou fournisseur",
    "SIREN",
    "Type",
    "HT",
    "TVA",
    "TTC",
    "État",
  ];
  const body = rows.map((r) => {
    const sign = r.avoir ? -1 : 1;
    return [
      r.direction === "envoyee" ? "Vente" : "Achat",
      r.issued_on,
      r.numero,
      r.party,
      r.siren ?? "",
      r.avoir ? "Avoir" : "Facture",
      r.total_ht_cents === null ? "" : csvAmount(sign * Math.abs(r.total_ht_cents)),
      r.total_tva_cents === null ? "" : csvAmount(sign * Math.abs(r.total_tva_cents)),
      csvAmount(sign * Math.abs(r.total_ttc_cents)),
      r.state,
    ]
      .map(csvCell)
      .join(";");
  });
  return [head.join(";"), ...body].join("\r\n") + "\r\n";
}
