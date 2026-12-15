import {
  amendmentTotals,
  type AmendmentDirection,
  type AmendmentPaymentMode,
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
  /** Paiement de l'avenant (lot 112 F2) : ajouté au solde, ou acompte à la signature. */
  payment: AmendmentPaymentView;
  /** Acompte demandé d'un avenant signé (null : aucun). */
  deposit: AmendmentDepositState | null;
  /** Avoirs de trop-perçu émis à la signature. */
  creditNotes: AmendmentCreditNote[];
  /** Trop-perçu à rendre au client (null : aucun). */
  refund: AmendmentRefundState | null;
};

export type AmendmentPaymentView = {
  mode: AmendmentPaymentMode;
  depositPercent: number | null;
  depositCents: number;
  toBalanceCents: number;
};

/** État de l'acompte (app.amendment_state) : au_solde = chantier réceptionné, compris au solde. */
export type AmendmentDepositState = {
  amountCents: number;
  status: "a_payer" | "en_cours" | "paye" | "au_solde";
  canPay: boolean;
  paidOn: string | null;
  method: string | null;
  invoiceId: string | null;
  invoiceNumero: string | null;
};

export type AmendmentCreditNote = {
  invoiceId: string;
  numero: string;
  issuedOn: string | null;
  amountCents: number;
  creditedNumero: string | null;
  refundStatus: "a_rembourser" | "rembourse" | null;
  refundedOn: string | null;
  refundMethod: string | null;
};

export type AmendmentRefundState = {
  amountCents: number;
  status: "a_rembourser" | "rembourse";
  refundedOn: string | null;
  canRefundByCard: boolean;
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

const DEPOSIT_STATUSES = ["a_payer", "en_cours", "paye", "au_solde"] as const;

/** Acompte d'un avenant signé (state.deposit, aussi dans client_amendments). */
export function parseAmendmentDeposit(raw: unknown): AmendmentDepositState | null {
  const d = obj(raw);
  const status = DEPOSIT_STATUSES.find((s) => s === d.status);
  if (!status || num(d.amount_cents) <= 0) return null;
  return {
    amountCents: num(d.amount_cents),
    status,
    canPay: d.can_pay === true,
    paidOn: str(d.paid_on),
    method: str(d.method),
    invoiceId: str(d.invoice_id),
    invoiceNumero: str(d.invoice_numero),
  };
}

/** Trop-perçu d'un avenant (state.refund, aussi dans client_amendments). */
export function parseAmendmentRefund(raw: unknown): AmendmentRefundState | null {
  const r = obj(raw);
  if (num(r.amount_cents) <= 0) return null;
  return {
    amountCents: num(r.amount_cents),
    status: r.status === "rembourse" ? "rembourse" : "a_rembourser",
    refundedOn: str(r.refunded_on),
    canRefundByCard: r.can_refund_by_card === true,
  };
}

function creditNote(raw: unknown): AmendmentCreditNote {
  const n = obj(raw);
  return {
    invoiceId: str(n.invoice_id) ?? "",
    numero: str(n.numero) ?? "",
    issuedOn: str(n.issued_on),
    amountCents: num(n.amount_cents),
    creditedNumero: str(n.credited_numero),
    refundStatus:
      n.refund_status === "rembourse" || n.refund_status === "a_rembourser"
        ? n.refund_status
        : null,
    refundedOn: str(n.refunded_on),
    refundMethod: str(n.refund_method),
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
    // L'état (app.amendment_state) fait foi ; le document figé d'un avenant envoyé avant F2 n'a
    // pas ces champs.
    payment: {
      mode: (state.payment_mode ?? a.payment_mode) === "acompte" ? "acompte" : "solde",
      depositPercent:
        typeof (state.deposit_percent ?? a.deposit_percent) === "number"
          ? ((state.deposit_percent ?? a.deposit_percent) as number)
          : null,
      depositCents: num(state.deposit_cents ?? a.deposit_cents),
      toBalanceCents:
        typeof (state.to_balance_cents ?? a.to_balance_cents) === "number"
          ? ((state.to_balance_cents ?? a.to_balance_cents) as number)
          : num(a.total_ttc_cents),
    },
    deposit: parseAmendmentDeposit(state.deposit),
    creditNotes: (Array.isArray(state.credit_notes) ? state.credit_notes : [])
      .map(creditNote)
      .filter((n) => n.invoiceId),
    refund: parseAmendmentRefund(state.refund),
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
