/**
 * Émission des factures aux clients professionnels par la plateforme agréée SUPER PDP (lot 122,
 * lot E, F-317, ADR 0506). Une fois l'entreprise reliée (lot B), chaque facture à un client qui a
 * un SIREN part en facture électronique : MENAO cherche l'adresse du client dans l'annuaire,
 * traduit la facture figée (lot A) au format EN 16931 (JSON de SUPER PDP), qui en fait un
 * Factur-X avec le PDF habituel ; les statuts officiels reviennent à chaque relève.
 *
 * Fichier AUTONOME (aucun import) : il est aussi lu par les Edge Functions (Deno).
 *
 * TODO(legal) : cadre de facturation (B1/S1, B2/S2, B4/S4), traitement de la retenue de garantie,
 * adresse de livraison = adresse du chantier, mention de l'option sur les débits, mentions de
 * pénalités, facture d'acompte en type 386 : à faire confirmer par l'expert-comptable.
 */

/** Factures envoyées au plus par relève. */
export const EINVOICE_EMISSION_MAX_PER_SYNC = 25;
/** Un envoi refusé par la plateforme est retenté au plus 5 fois, puis laissé à l'équipe. */
export const EINVOICE_EMISSION_MAX_ATTEMPTS = 5;

/**
 * Bac à sable : l'annuaire français y est vide ; les entreprises fictives sont jointes par leur
 * adresse Peppol, celle des factures d'essai de SUPER PDP.
 */
export const SUPERPDP_SANDBOX_DIRECTORY: Record<string, string> = {
  "000000001": "0225:315143296_143950",
  "000000002": "0225:315143296_143951",
};

type Env = "sandbox" | "production";

/** Adresse de réception du client (annuaire), ou null s'il n'en a pas. */
export function einvoiceRecipient(
  env: Env,
  siren: string,
  entries: { identifier?: unknown; is_active?: unknown }[],
): string | null {
  const number = siren.replace(/\s/g, "");
  if (!/^[0-9]{9}$/.test(number)) return null;
  if (env === "sandbox") return SUPERPDP_SANDBOX_DIRECTORY[number] ?? null;
  const active = entries.find(
    (e) =>
      e.is_active === true &&
      typeof e.identifier === "string" &&
      e.identifier.trim().length > 0 &&
      e.identifier.trim().length <= 80,
  );
  return active ? (active.identifier as string).trim() : null;
}

/** « 0225:123456789 » → { scheme: "0225", value: "123456789" } ; sans préfixe : schéma 0225. */
export function electronicAddress(address: string): { scheme: string; value: string } | null {
  const text = address.trim();
  if (!text) return null;
  const match = /^([0-9]{4}):(.+)$/.exec(text);
  return match?.[1] && match[2]
    ? { scheme: match[1], value: match[2].trim() }
    : { scheme: "0225", value: text };
}

/** SIREN d'un client professionnel (9 chiffres), ou null. */
export function clientSiren(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\s/g, "");
  return /^[0-9]{9}$/.test(digits) ? digits : null;
}

// ---------------------------------------------------------------------------------------------
// Statuts
// ---------------------------------------------------------------------------------------------

/**
 * État d'une facture envoyée, tel que le montrent MENAO et l'admin :
 *  - a_envoyer : pas encore partie (relève suivante) ;
 *  - sans_plateforme : le client n'a pas d'adresse dans l'annuaire (PDF par e-mail, lot D) ;
 *  - en_correction : refusée par SUPER PDP avant l'envoi, l'équipe corrige ;
 *  - deposee, recue, prise_en_charge, approuvee, litige, suspendue, refusee, rejetee, encaissee :
 *    statuts officiels revenus de la plateforme.
 */
export const EINVOICE_EMISSION_STATES = [
  "a_envoyer",
  "sans_plateforme",
  "en_correction",
  "deposee",
  "recue",
  "prise_en_charge",
  "approuvee",
  "litige",
  "suspendue",
  "refusee",
  "rejetee",
  "encaissee",
] as const;
export type EInvoiceEmissionState = (typeof EINVOICE_EMISSION_STATES)[number];

const STATUS_STATE: Record<string, EInvoiceEmissionState> = {
  "api:uploaded": "deposee",
  "api:validated": "deposee",
  "api:sent": "deposee",
  "fr:200": "deposee",
  "fr:201": "deposee",
  "api:received": "recue",
  "api:acknowledged": "recue",
  "fr:202": "recue",
  "fr:203": "recue",
  "fr:204": "prise_en_charge",
  "api:accepted": "approuvee",
  "fr:205": "approuvee",
  "fr:206": "approuvee",
  "fr:207": "litige",
  "fr:208": "suspendue",
  "fr:209": "prise_en_charge",
  "fr:211": "approuvee",
  "fr:210": "refusee",
  "api:rejected": "rejetee",
  "api:invalid": "rejetee",
  "fr:213": "rejetee",
  "fr:212": "encaissee",
};

/** Un refus, un rejet ou l'encaissement ne sont plus remplacés par un statut plus ancien. */
const FINAL: EInvoiceEmissionState[] = ["refusee", "rejetee", "encaissee"];

/** Statut officiel (code SUPER PDP) → état MENAO ; null pour un statut sans effet (ppf:…). */
export function emissionStateOf(code: unknown): EInvoiceEmissionState | null {
  return typeof code === "string" ? (STATUS_STATE[code] ?? null) : null;
}

/**
 * Nouvel état après un statut reçu (dans l'ordre des événements). L'encaissement l'emporte sur
 * tout ; un refus ou un rejet ne sont remplacés que par l'encaissement.
 */
export function nextEmissionState(
  current: EInvoiceEmissionState,
  code: unknown,
): EInvoiceEmissionState {
  const next = emissionStateOf(code);
  if (!next || next === current) return current;
  if (next === "encaissee") return next;
  if (FINAL.includes(current)) return current;
  return next;
}

/** Ton de la mention sous la facture. */
export function emissionTone(
  state: EInvoiceEmissionState,
): "ok" | "attente" | "alerte" | "erreur" | "neutre" {
  switch (state) {
    case "prise_en_charge":
    case "approuvee":
    case "encaissee":
      return "ok";
    case "a_envoyer":
    case "deposee":
    case "recue":
      return "attente";
    case "litige":
    case "suspendue":
    case "en_correction":
      return "alerte";
    case "refusee":
    case "rejetee":
      return "erreur";
    default:
      return "neutre";
  }
}

/**
 * Motif court d'un refus de la plateforme (réponse 400 à la conversion ou au dépôt), sans donnée
 * personnelle : règle de contrôle (« BR-FR-CO-09 »), vendeur ou acheteur qui ne correspond pas à
 * l'entreprise reliée, sinon « validation ».
 */
export function emissionValidationCode(message: unknown): string {
  if (typeof message !== "string") return "validation";
  const rule = /\b(BR-[A-Z0-9-]+)/.exec(message)?.[1];
  if (rule) return rule.slice(0, 40);
  const text = message.toLowerCase();
  if (/ne correspond pas/.test(text) && /vendeur|seller/.test(text)) return "vendeur";
  if (/ne correspond pas/.test(text) && /acheteur|buyer/.test(text)) return "acheteur";
  return "validation";
}

/** Code motif d'un refus ou d'un litige (MDT-113), court et sans donnée personnelle. */
export function emissionReasonCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().slice(0, 40);
  return /^[A-Za-z0-9_.:-]+$/.test(code) ? code : null;
}

/** Message du client (note d'un refus ou d'un litige), sur une ligne, 300 caractères au plus. */
export function emissionNote(details: unknown): string | null {
  if (!Array.isArray(details)) return null;
  for (const detail of details) {
    const notes = (detail as { notes?: unknown })?.notes;
    if (!Array.isArray(notes)) continue;
    for (const note of notes) {
      const contents = (note as { contents?: unknown })?.contents;
      if (!Array.isArray(contents)) continue;
      for (const c of contents) {
        const text = (c as { content?: unknown })?.content;
        if (typeof text === "string" && text.trim()) {
          return text.replace(/\s+/g, " ").trim().slice(0, 300);
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Facture EN 16931 (JSON de SUPER PDP)
// ---------------------------------------------------------------------------------------------

type VatPart = { rateBp: number; baseHtCents: number; tvaCents: number };

export type EmissionLine = {
  designation?: string | null;
  description?: string | null;
  quantity_milli?: number | null;
  unit?: string | null;
  unit_price_ht_cents?: number | null;
  total_ht_cents?: number | null;
  vat_rate_bp?: number | null;
};

/** Facture figée (document du lot A), dans la mesure utile à la facture électronique. */
export type EmissionDocument = {
  invoice: {
    numero: string;
    kind: string;
    issued_on: string;
    paid_on?: string | null;
    due_on?: string | null;
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    vat_breakdown: VatPart[];
    title?: string | null;
    reason?: string | null;
    credited?: { numero: string; issued_on: string } | null;
    operation_category?: string | null;
    retention?: { mode?: string; cents?: number | null } | null;
  };
  quote?: { numero?: string | null } | null;
  amendment?: { number?: number | null } | null;
  situation?: { number?: number | null } | null;
  deposits?: { numero?: string | null }[] | null;
  chantier?: { title?: string | null; adresse?: string | null } | null;
  issuer: {
    raison_sociale?: string | null;
    nom_commercial?: string | null;
    siret?: string | null;
    tva_intracom?: string | null;
    assujetti_tva?: boolean | null;
    tva_sur_debits?: boolean | null;
    adresse_ligne?: string | null;
    code_postal?: string | null;
    commune?: string | null;
  };
  client: {
    company?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    siren?: string | null;
    vat_number?: string | null;
    adresse?: string | null;
    code_postal?: string | null;
    ville_nom?: string | null;
  };
  lines?: EmissionLine[] | null;
};

export type EnInvoice = Record<string, unknown>;

export const VAT_EXEMPTION_TEXT = "TVA non applicable, art. 293 B du CGI";

const UNIT_CODES: Record<string, string> = {
  u: "C62",
  unite: "C62",
  forfait: "LS",
  ens: "LS",
  m: "MTR",
  ml: "MTR",
  m2: "MTK",
  m3: "MTQ",
  h: "HUR",
  heure: "HUR",
  j: "DAY",
  jour: "DAY",
  kg: "KGM",
  t: "TNE",
  l: "LTR",
};

/** Centimes → « 1234.56 » (signe compris). */
export function enAmount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Points de base → « 20.0 », « 5.5 », « 0.0 ». */
export function enRate(rateBp: number): string {
  const tenths = Math.round(rateBp / 10);
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

function enQuantity(milli: number): string {
  const sign = milli < 0 ? "-" : "";
  const abs = Math.abs(Math.round(milli));
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, "0")}`;
}

function text(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const t = value.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

function addressOf(
  line: unknown,
  postCode: unknown,
  city: unknown,
): { country_code: string; address_line1?: string; post_code?: string; city?: string } {
  const out: { country_code: string; address_line1?: string; post_code?: string; city?: string } = {
    country_code: "FR",
  };
  const l = text(line);
  const p = text(postCode, 10);
  const c = text(city, 100);
  if (l) out.address_line1 = l;
  if (p) out.post_code = p;
  if (c) out.city = c;
  return out;
}

/** Libellé d'une ligne de synthèse, selon la nature de la facture. */
function summaryLabel(doc: EmissionDocument): string {
  const q = text(doc.quote?.numero, 40);
  const devis = q ? ` du devis ${q}` : "";
  const inv = doc.invoice;
  switch (inv.kind) {
    case "acompte":
      return `Acompte${devis}`;
    case "demarrage":
      return `Paiement au démarrage des travaux${devis}`;
    case "acompte_avenant": {
      const n = doc.amendment?.number;
      return `Acompte sur l'avenant${n ? ` n° ${n}` : ""}${devis}`;
    }
    case "situation": {
      const n = doc.situation?.number;
      return `Situation de travaux${n ? ` n° ${n}` : ""}${devis}`;
    }
    case "avoir": {
      const c = text(inv.credited?.numero, 40);
      const r = text(inv.reason, 120);
      return `Avoir${c ? ` sur la facture ${c}` : ""}${r ? ` : ${r}` : ""}`;
    }
    case "solde":
      return `Solde des travaux${devis}`;
    default:
      return text(inv.title, 150) ?? (q ? `Travaux${devis}` : "Prestation");
  }
}

/** Facture d'acompte (386), avoir (381) ou facture (380). */
export function enTypeCode(kind: string): 380 | 381 | 386 {
  if (kind === "avoir") return 381;
  if (kind === "acompte" || kind === "demarrage" || kind === "acompte_avenant") return 386;
  return 380;
}

/**
 * Cadre de facturation (BT-23) : biens (B) ou services (S) ; 2 = déjà payée, 4 = facture
 * définitive après acompte, 1 sinon. TODO(legal) : à confirmer par l'expert-comptable.
 */
export function enBusinessProcess(doc: EmissionDocument): string {
  const letter = doc.invoice.operation_category === "biens" ? "B" : "S";
  const paid = !!doc.invoice.paid_on && doc.invoice.paid_on <= doc.invoice.issued_on;
  if (paid && doc.invoice.kind !== "avoir") return `${letter}2`;
  if (doc.invoice.kind === "solde" && (doc.deposits?.length ?? 0) > 0) return `${letter}4`;
  return `${letter}1`;
}

type EnLine = Record<string, unknown>;

/**
 * Facture EN 16931 (JSON SUPER PDP) depuis la facture figée, ou une raison si elle ne peut pas
 * partir telle quelle (l'équipe corrige). Les lignes détaillées sont gardées quand elles existent ;
 * l'écart avec les montants facturés (acomptes déjà facturés, situations) est porté par taux sur
 * une ligne « déjà facturé », pour que les totaux soient exactement ceux de la facture.
 */
export function enInvoiceOf(
  doc: EmissionDocument,
  addresses: { seller: string; buyer: string },
): { ok: true; invoice: EnInvoice } | { ok: false; reason: string } {
  const inv = doc.invoice;
  const siren = clientSiren(doc.client.siren);
  if (!siren) return { ok: false, reason: "siren_client" };
  const seller = electronicAddress(addresses.seller);
  const buyer = electronicAddress(addresses.buyer);
  if (!seller || !buyer) return { ok: false, reason: "adresse" };
  const sellerSiren = (inv && text(doc.issuer.siret, 14)?.replace(/\s/g, "").slice(0, 9)) ?? null;
  if (!sellerSiren || !/^[0-9]{9}$/.test(sellerSiren)) return { ok: false, reason: "siren" };
  const sellerName = text(doc.issuer.raison_sociale) ?? text(doc.issuer.nom_commercial);
  const buyerName =
    text(doc.client.company) ??
    text([doc.client.first_name, doc.client.last_name].filter(Boolean).join(" "));
  if (!sellerName || !buyerName) return { ok: false, reason: "nom" };

  const breakdown = (Array.isArray(inv.vat_breakdown) ? inv.vat_breakdown : []).filter(
    (v) => Number.isInteger(v.rateBp) && Number.isInteger(v.baseHtCents),
  );
  if (breakdown.length === 0) return { ok: false, reason: "tva" };
  const sumBase = breakdown.reduce((s, v) => s + v.baseHtCents, 0);
  const sumTva = breakdown.reduce((s, v) => s + (v.tvaCents ?? 0), 0);
  if (sumBase !== inv.total_ht_cents || sumTva !== inv.total_tva_cents) {
    return { ok: false, reason: "totaux" };
  }
  if (inv.total_ht_cents + inv.total_tva_cents !== inv.total_ttc_cents) {
    return { ok: false, reason: "totaux" };
  }
  if (inv.total_ttc_cents < 0) return { ok: false, reason: "negatif" };

  const exempt = doc.issuer.assujetti_tva === false;
  const category = (rateBp: number) => (exempt ? "E" : rateBp === 0 ? "Z" : "S");
  const vatInfo = (rateBp: number) => ({
    invoiced_item_vat_category_code: category(rateBp),
    invoiced_item_vat_rate: enRate(exempt ? 0 : rateBp),
  });

  // Lignes détaillées (solde, facture libre), si tous leurs taux figurent dans la TVA facturée.
  const rates = new Set(breakdown.map((v) => v.rateBp));
  const detailed = (doc.lines ?? []).filter(
    (l) => Number.isInteger(l.total_ht_cents) && Number.isInteger(l.vat_rate_bp),
  );
  const useDetail =
    inv.kind !== "avoir" &&
    detailed.length > 0 &&
    detailed.length <= 500 &&
    detailed.every((l) => rates.has(l.vat_rate_bp as number));

  const lines: EnLine[] = [];
  const id = () => String(lines.length + 1).padStart(3, "0");
  if (useDetail) {
    for (const l of detailed) {
      const net = l.total_ht_cents as number;
      const qMilli =
        Number.isInteger(l.quantity_milli) && (l.quantity_milli as number) !== 0
          ? (l.quantity_milli as number)
          : 1000;
      // Prix unitaire jamais négatif : une remise passe par une quantité négative.
      const unitPrice = Number.isInteger(l.unit_price_ht_cents)
        ? (l.unit_price_ht_cents as number)
        : Math.round((net * 1000) / qMilli);
      const negative = unitPrice < 0;
      const name = text(l.designation, 200) ?? "Prestation";
      const description = text(l.description, 1000);
      lines.push({
        identifier: id(),
        invoiced_quantity: enQuantity(negative ? -qMilli : qMilli),
        invoiced_quantity_code: UNIT_CODES[(l.unit ?? "").toLowerCase()] ?? "C62",
        net_amount: enAmount(net),
        price_details: { item_net_price: enAmount(Math.abs(unitPrice)) },
        vat_information: vatInfo(l.vat_rate_bp as number),
        item_information: description ? { name, description } : { name },
      });
    }
  }
  // Par taux : ligne de synthèse (sans détail), ou ligne d'écart (déjà facturé).
  const already = (doc.deposits ?? [])
    .map((d) => text(d?.numero, 40))
    .filter((n): n is string => !!n);
  for (const v of breakdown) {
    const linesTotal = useDetail
      ? detailed
          .filter((l) => l.vat_rate_bp === v.rateBp)
          .reduce((s, l) => s + (l.total_ht_cents as number), 0)
      : 0;
    const gap = v.baseHtCents - linesTotal;
    if (gap === 0) continue;
    const name = !useDetail
      ? summaryLabel(doc)
      : gap < 0
        ? `Déjà facturé${already.length ? ` (${already.join(", ")})` : " (acomptes et situations)"}`
        : "Complément";
    lines.push({
      identifier: id(),
      invoiced_quantity: gap < 0 ? "-1.000" : "1.000",
      invoiced_quantity_code: "C62",
      net_amount: enAmount(gap),
      price_details: { item_net_price: enAmount(Math.abs(gap)) },
      vat_information: vatInfo(v.rateBp),
      item_information: { name },
    });
  }
  if (lines.length === 0) {
    // Facture à zéro : une ligne nulle, pour rester valable.
    lines.push({
      identifier: id(),
      invoiced_quantity: "1.000",
      invoiced_quantity_code: "C62",
      net_amount: "0.00",
      price_details: { item_net_price: "0.00" },
      vat_information: vatInfo(breakdown[0]?.rateBp ?? 0),
      item_information: { name: summaryLabel(doc) },
    });
  }

  const paid = !!inv.paid_on && inv.paid_on <= inv.issued_on && inv.kind !== "avoir";
  const notes: { subject_code?: string; note: string }[] = [
    {
      subject_code: "PMD",
      note: "En cas de retard de paiement : pénalités au taux de trois fois le taux d'intérêt légal.",
    },
    { subject_code: "PMT", note: "Indemnité forfaitaire pour frais de recouvrement : 40 €." },
    { subject_code: "AAB", note: "Pas d'escompte pour paiement anticipé." },
  ];
  if (!exempt && doc.issuer.tva_sur_debits) {
    notes.push({ note: "Option pour le paiement de la taxe d'après les débits." });
  }
  const retention = inv.retention;
  const retentionCents = retention?.mode === "retenue" ? (retention.cents ?? 0) : 0;
  if (Number.isInteger(retentionCents) && retentionCents > 0) {
    notes.push({
      note: `Retenue de garantie de ${enAmount(retentionCents).replace(".", ",")} € TTC, payable à sa libération.`,
    });
  }

  const vatBreakDown = breakdown.map((v) => {
    const row: Record<string, unknown> = {
      vat_category_taxable_amount: enAmount(v.baseHtCents),
      vat_category_tax_amount: enAmount(exempt ? 0 : v.tvaCents),
      vat_category_code: category(v.rateBp),
      vat_category_rate: enRate(exempt ? 0 : v.rateBp),
    };
    if (exempt) {
      row.vat_exemption_reason = VAT_EXEMPTION_TEXT;
      row.vat_exemption_reason_code = "VATEX-FR-FRANCHISE";
    }
    return row;
  });

  const sellerVat = text(doc.issuer.tva_intracom, 20)?.replace(/\s/g, "");
  const buyerVat = text(doc.client.vat_number, 20)?.replace(/\s/g, "");
  const siret = text(doc.issuer.siret, 20)?.replace(/\s/g, "");
  const chantierAddress = text(doc.chantier?.adresse);

  const invoice: EnInvoice = {
    number: inv.numero,
    issue_date: inv.issued_on,
    type_code: enTypeCode(inv.kind),
    currency_code: "EUR",
    // Déjà payée (cadre 2) : l'échéance est la date du paiement (BR-FR-CO-09).
    payment_due_date: paid ? inv.paid_on : inv.due_on || inv.issued_on,
    notes,
    process_control: {
      business_process_type: enBusinessProcess(doc),
      specification_identifier: "urn:cen.eu:en16931:2017",
    },
    ...(inv.kind === "avoir" && inv.credited?.numero
      ? {
          preceding_invoice_references: [
            { reference: inv.credited.numero, issue_date: inv.credited.issued_on },
          ],
        }
      : {}),
    ...(text(doc.quote?.numero, 40) ? { contract_reference: text(doc.quote?.numero, 40) } : {}),
    seller: {
      name: sellerName,
      ...(text(doc.issuer.nom_commercial) && text(doc.issuer.nom_commercial) !== sellerName
        ? { trading_name: text(doc.issuer.nom_commercial) }
        : {}),
      ...(siret && /^[0-9]{14}$/.test(siret)
        ? { identifiers: [{ value: siret, scheme: "0009" }] }
        : {}),
      legal_registration_identifier: { value: sellerSiren, scheme: "0002" },
      ...(sellerVat && !exempt ? { vat_identifier: sellerVat } : {}),
      electronic_address: seller,
      postal_address: addressOf(
        doc.issuer.adresse_ligne,
        doc.issuer.code_postal,
        doc.issuer.commune,
      ),
    },
    buyer: {
      name: buyerName,
      legal_registration_identifier: { value: siren, scheme: "0002" },
      ...(buyerVat ? { vat_identifier: buyerVat } : {}),
      electronic_address: buyer,
      postal_address: addressOf(doc.client.adresse, doc.client.code_postal, doc.client.ville_nom),
    },
    delivery_information: { delivery_date: inv.issued_on },
    ...(chantierAddress
      ? { deliver_to_address: { country_code: "FR", address_line1: chantierAddress } }
      : {}),
    totals: {
      sum_invoice_lines_amount: enAmount(inv.total_ht_cents),
      total_without_vat: enAmount(inv.total_ht_cents),
      total_vat_amount: { value: enAmount(exempt ? 0 : inv.total_tva_cents), currency_code: "EUR" },
      total_with_vat: enAmount(inv.total_ttc_cents),
      ...(paid ? { paid_amount: enAmount(inv.total_ttc_cents) } : {}),
      amount_due_for_payment: enAmount(paid ? 0 : inv.total_ttc_cents),
    },
    vat_break_down: vatBreakDown,
    lines,
  };
  return { ok: true, invoice };
}

/** Identifiant de la facture chez SUPER PDP (idempotence) : une facture ne part qu'une fois. */
export function emissionExternalId(invoiceId: string): string {
  return `fac-${invoiceId}`;
}

/**
 * Statut « Encaissée » (fr:212) à envoyer quand la facture est payée. TODO(legal) : montants par
 * taux à joindre (MDT-207 « MEN ») à confirmer ; on transmet le net encaissé par taux.
 */
export function encaisseeEvent(input: {
  platformInvoiceId: string;
  paidOn: string;
  vatBreakdown: VatPart[];
}): Record<string, unknown> | null {
  if (!/^[0-9]{1,15}$/.test(input.platformInvoiceId)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) return null;
  return {
    invoice_id: Number(input.platformInvoiceId),
    status_code: "fr:212",
    details: [
      {
        reported_data: input.vatBreakdown.map((v) => ({
          type_code: "MEN",
          amount: enAmount(v.baseHtCents + v.tvaCents),
          currency_code: "EUR",
          date: input.paidOn,
          value_percent: enRate(v.rateBp),
        })),
      },
    ],
  };
}
