/**
 * Données renvoyées par la fonction SQL quote_document (noms de la base) → données du devis.
 * Partagé par l'Edge Function generate-pdf et l'aperçu web (ADR 0020).
 */
import { documentStyle } from "../../core/src/document-style.ts";
import { FORMES_JURIDIQUES } from "../../core/src/legal-forms.ts";
import { issuerDisplayName } from "../../core/src/vat-regime.ts";
import {
  QUOTE_VALIDITY_DAYS,
  type PaymentTrigger,
  type QuoteLineType,
  type QuoteUnit,
} from "../../core/src/quote.ts";
import { days } from "./format.ts";
import type { QuotePdfData } from "./quote-model.ts";

export type QuoteDocument = {
  quote: {
    id: string;
    artisan_id: string;
    status: string;
    numero: string | null;
    version: number;
    /** AAAA-MM-JJ, heure de Paris. */
    issued_on: string;
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    vat_breakdown: { rateBp: number; baseHtCents: number; tvaCents: number }[];
    /** Remise (lot 111), seulement quand le devis en a une. */
    discount_ht_cents?: number;
    discount_percent_bp?: number | null;
    /** Devis signé (F-13) : PDF signé chez le prestataire, conservé. */
    signed_at?: string | null;
    signed_pdf_path?: string | null;
    /** Retenue de garantie (lot 114), seulement quand l'option est prise. */
    retention?: { mode: "retenue" | "caution"; percent?: number; amount_cents?: number };
  };
  lines: {
    type: QuoteLineType;
    designation: string;
    description: string | null;
    quantity_milli: number;
    unit: QuoteUnit;
    unit_price_ht_cents: number;
    vat_rate_bp: number;
    total_ht_cents: number;
    /** Lot 111 : présents seulement quand ils servent. */
    section?: string;
    is_option?: boolean;
    unit_label?: string;
  }[];
  issuer: {
    raison_sociale: string | null;
    nom_commercial: string | null;
    forme_juridique_code: string | null;
    siret: string | null;
    tva_intracom: string | null;
    assujetti_tva: boolean | null;
    /** TVA de l'artisan (lot 118, ADR 0502), figée à l'envoi ; absente des anciens documents. */
    regime_tva?: string | null;
    tva_sur_debits?: boolean;
    immatriculation?: string | null;
    capital_social_cents?: number | null;
    adresse_ligne: string | null;
    code_postal: string | null;
    commune: string | null;
    email: string | null;
    phone: string | null;
    /** Logo des documents (bucket privé artisan-logos), figé à l'envoi ; absent des anciens devis. */
    logo_path?: string | null;
    /** Habillage du document (lot 116, ADR 0499), figé à l'envoi ; absent des anciens documents. */
    doc_style?: unknown;
    /** Activité non soumise à l'assurance décennale obligatoire ; absent des anciens devis. */
    decennale_non_soumis?: boolean;
    decennale: {
      assureur: string | null;
      numero: string | null;
      couverture: string | null;
      date_fin: string | null;
    } | null;
  };
  client: { first_name: string | null; last_name: string | null };
  chantier: {
    title: string;
    adresse: string | null;
    code_postal: string | null;
    ville_nom: string | null;
    /** Origine du chantier (lot 111) : « client » = client du carnet ; absente des anciens devis. */
    origin?: "menao" | "client";
  };
  /** Note en bas des devis (F-236), figée à l'envoi ; absente des devis d'avant. */
  note?: string | null;
  /** Note propre au devis (lot 111), seulement quand il y en a une. */
  quote_note?: string | null;
  /** Validité des réglages (F-236), pour l'aperçu d'un brouillon. */
  validity_days?: number | null;
  /** Modalités fixées à l'envoi (F-21) ; null pour un brouillon. */
  terms: {
    valid_until: string;
    start_date: string;
    duration_days: number;
    schedule: { percent: number; trigger: PaymentTrigger; amount_cents: number }[];
  } | null;
};

/** Adresse « 1 Rue de l'Exemple 06000 Nice » → voie, puis code postal et commune. */
export function addressLines(
  label: string | null,
  codePostal: string | null,
  commune: string | null,
): string[] {
  const value = label?.trim();
  const city = [codePostal, commune].filter(Boolean).join(" ");
  if (value) {
    const m = /^(.+?)\s+(\d{5}\s+\S.*)$/.exec(value);
    if (m?.[1] && m[2]) return [m[1], m[2]];
    // Voie seule (client du carnet, lot 111) : code postal et commune sont à part.
    return city && !/\b\d{5}\b/.test(value) ? [value, city] : [value];
  }
  return city ? [city] : [];
}

/** Artisan d'après les données de la base ; attestation décennale échue à la date donnée : non reprise. */
export function issuerData(
  issuer: QuoteDocument["issuer"],
  onDate: string,
): QuotePdfData["issuer"] {
  const decennale = issuer.decennale;
  const insured = decennale && (!decennale.date_fin || decennale.date_fin >= onDate);
  return {
    // « EI » après le nom d'un entrepreneur individuel (lot 118, ADR 0502).
    name: issuerDisplayName(
      issuer.raison_sociale ?? issuer.nom_commercial ?? "",
      issuer.forme_juridique_code,
    ),
    tradeName: issuer.nom_commercial,
    addressLines: [
      issuer.adresse_ligne ?? "",
      [issuer.code_postal, issuer.commune].filter(Boolean).join(" "),
    ].filter(Boolean),
    siret: issuer.siret,
    legalForm: issuer.forme_juridique_code
      ? (FORMES_JURIDIQUES[issuer.forme_juridique_code] ?? null)
      : null,
    vatNumber: issuer.tva_intracom,
    vatExempt: issuer.assujetti_tva === false,
    ...(issuer.immatriculation ? { registration: issuer.immatriculation } : {}),
    ...(typeof issuer.capital_social_cents === "number" && issuer.capital_social_cents > 0
      ? { capitalCents: issuer.capital_social_cents }
      : {}),
    ...(issuer.tva_sur_debits && issuer.assujetti_tva !== false ? { vatOnDebits: true } : {}),
    email: issuer.email,
    phone: issuer.phone,
    insurance: insured
      ? { insurer: decennale.assureur, policy: decennale.numero, coverage: decennale.couverture }
      : null,
    ...(issuer.decennale_non_soumis ? { insuranceExempt: true } : {}),
  };
}

/** Client et chantier. TODO(legal) : le particulier n'a pas encore d'adresse propre ; celle du chantier. */
export function partiesData(
  client: QuoteDocument["client"],
  chantier: QuoteDocument["chantier"],
): Pick<QuotePdfData, "client" | "site"> {
  const site = addressLines(chantier.adresse, chantier.code_postal, chantier.ville_nom);
  return {
    client: {
      name: [client.first_name, client.last_name].filter(Boolean).join(" "),
      addressLines: site,
    },
    site: { title: chantier.title, addressLines: site },
  };
}

/**
 * Brouillon : aperçu (numéro, échéance de validité, dates et échéancier fixés à l'envoi, F-21).
 * Devis envoyé : données figées à l'envoi.
 */
export function quotePdfData(doc: QuoteDocument): QuotePdfData {
  const { quote, terms } = doc;
  return {
    preview: quote.status === "brouillon",
    numero: quote.numero,
    issuedOn: quote.issued_on,
    validUntil: terms?.valid_until ?? null,
    validityDays: doc.validity_days ?? QUOTE_VALIDITY_DAYS,
    note: doc.note ?? null,
    issuer: issuerData(doc.issuer, quote.issued_on),
    style: documentStyle(doc.issuer.doc_style),
    ...partiesData(doc.client, doc.chantier),
    ...(doc.chantier.origin === "client" ? { ownClient: true } : {}),
    startDate: terms?.start_date ?? null,
    duration: terms ? days(terms.duration_days) : null,
    schedule: (terms?.schedule ?? []).map((t) => ({
      percent: t.percent,
      trigger: t.trigger,
      amountCents: t.amount_cents,
    })),
    lines: doc.lines.map((l) => ({
      type: l.type,
      designation: l.designation,
      description: l.description,
      quantityMilli: l.quantity_milli,
      unit: l.unit,
      unitPriceHtCents: l.unit_price_ht_cents,
      vatRateBp: l.vat_rate_bp,
      totalHtCents: l.total_ht_cents,
      ...(l.section ? { section: l.section } : {}),
      ...(l.is_option ? { isOption: true } : {}),
      ...(l.unit_label ? { unitLabel: l.unit_label } : {}),
    })),
    quoteNote: doc.quote_note ?? null,
    ...(quote.retention ? { retention: quoteRetention(quote.retention) } : {}),
    discount: quote.discount_ht_cents
      ? { amountCents: quote.discount_ht_cents, percentBp: quote.discount_percent_bp ?? null }
      : null,
    totals: {
      totalHtCents: quote.total_ht_cents,
      totalTvaCents: quote.total_tva_cents,
      totalTtcCents: quote.total_ttc_cents,
      vat: quote.vat_breakdown,
    },
  };
}

/** Option de retenue de garantie du devis (lot 114) : retenue (taux, montant) ou caution. */
function quoteRetention(
  r: NonNullable<QuoteDocument["quote"]["retention"]>,
): QuotePdfData["retention"] {
  if (r.mode === "caution") return { mode: "caution" };
  return r.percent
    ? { mode: "retenue", percent: r.percent, amountCents: r.amount_cents ?? 0 }
    : null;
}

/** « devis-apercu.pdf » pour un brouillon, sinon le numéro du devis. */
export function quotePdfFilename(data: QuotePdfData): string {
  return data.preview || !data.numero ? "devis-apercu.pdf" : `${data.numero}.pdf`;
}
