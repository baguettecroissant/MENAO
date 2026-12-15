import {
  amendmentTotals,
  type AmendmentDirection,
  type AmendmentLine,
  type QuoteLineType,
  type QuoteUnit,
} from "@menao/core";

/**
 * Avenant (lot 112 F1, F-295, ADR 0488) tel que renvoyé par amendment_document ou
 * client_amendment_document : figé à l'envoi, calculé tant que c'est un brouillon. Lu avec
 * prudence et remis en noms du cœur, pour l'espace pro, l'espace particulier et la page du lien.
 */
export type AmendmentStatus = "brouillon" | "envoye" | "signe" | "refuse" | "annule";

export type AmendmentView = {
  id: string;
  number: number | null;
  status: AmendmentStatus;
  extraDays: number;
  lines: AmendmentLine[];
  totals: {
    plusHtCents: number;
    moinsHtCents: number;
    totalHtCents: number;
    totalTvaCents: number;
    totalTtcCents: number;
    vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  };
  quote: { id: string; numero: string | null; signedOn: string | null; totalTtcCents: number };
  contract: { quoteTtcCents: number; beforeTtcCents: number; afterTtcCents: number };
  /** Entreprise (nom commercial, sinon raison sociale). */
  issuer: string;
  sentAt: string | null;
  signedAt: string | null;
};

const STATUSES: readonly AmendmentStatus[] = ["brouillon", "envoye", "signe", "refuse", "annule"];

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

function line(raw: unknown): AmendmentLine {
  const l = obj(raw);
  return {
    direction: (l.direction === "moins" ? "moins" : "plus") as AmendmentDirection,
    type: (str(l.type) ?? "autre") as QuoteLineType,
    designation: str(l.designation) ?? "",
    description: str(l.description),
    quantityMilli: num(l.quantity_milli),
    unit: (str(l.unit) ?? "u") as QuoteUnit,
    unitPriceHtCents: num(l.unit_price_ht_cents),
    vatRateBp: num(l.vat_rate_bp),
    quoteLineId: str(l.quote_line_id),
  };
}

/** Null : document absent (aucun droit, avenant introuvable). */
export function parseAmendmentDocument(raw: unknown): AmendmentView | null {
  const doc = obj(raw);
  const a = obj(doc.amendment);
  const q = obj(doc.quote);
  const c = obj(doc.contract);
  const issuer = obj(doc.issuer);
  const state = obj(doc.state);
  const id = str(a.id);
  const status = STATUSES.find((s) => s === state.status);
  if (!id || !status) return null;
  return {
    id,
    number: typeof a.number === "number" ? a.number : null,
    status,
    extraDays: num(a.extra_days),
    lines: Array.isArray(a.lines) ? a.lines.map(line) : [],
    totals: {
      plusHtCents: num(a.plus_ht_cents),
      moinsHtCents: num(a.moins_ht_cents),
      totalHtCents: num(a.total_ht_cents),
      totalTvaCents: num(a.total_tva_cents),
      totalTtcCents: num(a.total_ttc_cents),
      vat: (Array.isArray(a.vat_breakdown) ? a.vat_breakdown : []).map((v) => ({
        rateBp: num(obj(v).rateBp),
        baseHtCents: num(obj(v).baseHtCents),
        tvaCents: num(obj(v).tvaCents),
      })),
    },
    quote: {
      id: str(q.id) ?? "",
      numero: str(q.numero),
      signedOn: str(q.signed_on),
      totalTtcCents: num(q.total_ttc_cents),
    },
    contract: {
      quoteTtcCents: num(c.quote_ttc_cents),
      beforeTtcCents: num(c.before_ttc_cents),
      afterTtcCents: num(c.after_ttc_cents),
    },
    issuer: str(issuer.nom_commercial) ?? str(issuer.raison_sociale) ?? "",
    sentAt: str(state.sent_at),
    signedAt: str(state.signed_at),
  };
}

/** Ce qui change pour le client, ligne par ligne, en TTC signé (calcul du cœur). */
export function amendmentLineTtcCents(l: AmendmentLine): number {
  return amendmentTotals([l]).totalTtcCents;
}

/**
 * Cases de la signature d'un avenant, comme la base (amendment_check_consents) : l'avenant et les
 * conditions du prestataire ; sur place chez un particulier, la rétractation en plus.
 */
export function amendmentSignatureConsents(retractation = false): string[] {
  return ["document", ...(retractation ? ["retractation"] : []), "cgu_prestataire"];
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** « +255,20 € », « −286,00 € » : montant d'avenant avec son sens. */
export function signedEuros(cents: number): string {
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  return `${sign}${euros.format(Math.abs(cents) / 100)}`;
}
