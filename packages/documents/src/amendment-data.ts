/**
 * Données renvoyées par les fonctions SQL amendment_document et client_amendment_document (noms de
 * la base) → données de l'avenant (lot 112 F1, F-295, ADR 0488). Partagé par l'Edge Function
 * generate-pdf, signature-create et le web. Émetteur, client et chantier : ceux du devis signé.
 */
import { documentStyle } from "../../core/src/document-style.ts";
import type { QuoteLineType, QuoteUnit } from "../../core/src/quote.ts";
import type { AmendmentPdfData } from "./amendment-model.ts";
import { issuerData, partiesData, type QuoteDocument } from "./quote-data.ts";
import type { WithdrawalData } from "./withdrawal-model.ts";

export type AmendmentDocument = {
  amendment: {
    id: string;
    artisan_id: string;
    /** Null pour un brouillon : numéro attribué à l'envoi. */
    number: number | null;
    /** AAAA-MM-JJ, heure de Paris (date d'envoi, ou du jour pour un brouillon). */
    issued_on: string;
    /** Jours de travaux en plus (positif) ou en moins (négatif). */
    extra_days: number;
    /**
     * Paiement : ajouté au solde (F1, et avenants figés avant F2), ou acompte à la signature et le
     * reste au solde (lot 112 F2).
     */
    payment: "solde" | "acompte";
    payment_mode?: "solde" | "acompte";
    /** Acompte : pourcentage (1 à 99) ; montants au centime inférieur, comme l'échéancier. */
    deposit_percent?: number | null;
    deposit_cents?: number;
    to_balance_cents?: number;
    lines: {
      direction: "plus" | "moins";
      type: QuoteLineType;
      designation: string;
      description: string | null;
      quantity_milli: number;
      unit: QuoteUnit;
      unit_price_ht_cents: number;
      vat_rate_bp: number;
      /** Toujours positif ; le sens porte le signe. */
      total_ht_cents: number;
    }[];
    plus_ht_cents: number;
    moins_ht_cents: number;
    /** Signés : négatifs pour une moins-value. */
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    vat_breakdown: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  };
  quote: {
    id: string;
    numero: string | null;
    /** AAAA-MM-JJ, heure de Paris. */
    signed_on: string | null;
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
  };
  contract: {
    quote_ttc_cents: number;
    /** Avenants déjà signés, sans celui-ci. */
    signed_amendments_ttc_cents: number;
    before_ttc_cents: number;
    after_ttc_cents: number;
  };
  issuer: QuoteDocument["issuer"];
  client: QuoteDocument["client"];
  chantier: QuoteDocument["chantier"];
  /** Ajouté par amendment_document et client_amendment_document (pas dans le document figé). */
  state?: {
    status: "brouillon" | "envoye" | "signe" | "refuse" | "annule";
    sent_at: string | null;
    signed_at: string | null;
    refused_at: string | null;
    cancelled_at: string | null;
    signed_pdf_path: string | null;
    /** Lot 112 F2 : paiement de l'avenant (état actuel, même pour un document figé avant F2). */
    payment_mode?: "solde" | "acompte";
    deposit_percent?: number | null;
    deposit_cents?: number;
    to_balance_cents?: number;
    /** Acompte de l'avenant signé : a_payer | en_cours | paye | au_solde (compris dans le solde). */
    deposit?: {
      amount_cents: number;
      status: "a_payer" | "en_cours" | "paye" | "au_solde";
      can_pay: boolean;
      payment_id: string | null;
      paid_on: string | null;
      method: string | null;
      invoice_id: string | null;
      invoice_numero: string | null;
    } | null;
    /** Avoirs de trop-perçu émis à la signature. */
    credit_notes?: {
      invoice_id: string;
      numero: string;
      issued_on: string;
      amount_cents: number;
      credited_numero: string;
      refund_status: "a_rembourser" | "rembourse" | null;
      refunded_on: string | null;
      refund_method: string | null;
    }[];
    /** Trop-perçu à rembourser au client, puis remboursé. */
    refund?: {
      amount_cents: number;
      status: "a_rembourser" | "rembourse";
      refunded_on: string | null;
      can_refund_by_card: boolean;
    } | null;
  };
};

/** Brouillon : aperçu (filigrane, numéro attribué à l'envoi). Avenant envoyé : données figées. */
export function amendmentPdfData(doc: AmendmentDocument): AmendmentPdfData {
  const { amendment: a, quote, contract } = doc;
  return {
    preview: doc.state?.status === "brouillon" || a.number === null,
    number: a.number,
    issuedOn: a.issued_on,
    quote: {
      numero: quote.numero,
      signedOn: quote.signed_on,
      totalTtcCents: quote.total_ttc_cents,
    },
    issuer: issuerData(doc.issuer, a.issued_on),
    style: documentStyle(doc.issuer.doc_style),
    ...partiesData(doc.client, doc.chantier),
    extraDays: a.extra_days,
    // Paiement figé dans le document (lot 112 F2) ; absent des avenants d'avant : ajouté au solde.
    payment:
      a.payment === "acompte" && a.deposit_percent && (a.deposit_cents ?? 0) > 0
        ? {
            mode: "acompte",
            depositPercent: a.deposit_percent,
            depositCents: a.deposit_cents ?? 0,
            toBalanceCents: a.to_balance_cents ?? a.total_ttc_cents - (a.deposit_cents ?? 0),
          }
        : { mode: "solde" },
    lines: a.lines.map((l) => ({
      direction: l.direction,
      type: l.type,
      designation: l.designation,
      description: l.description,
      quantityMilli: l.quantity_milli,
      unit: l.unit,
      unitPriceHtCents: l.unit_price_ht_cents,
      vatRateBp: l.vat_rate_bp,
      totalHtCents: l.total_ht_cents,
    })),
    totals: {
      plusHtCents: a.plus_ht_cents,
      moinsHtCents: a.moins_ht_cents,
      totalHtCents: a.total_ht_cents,
      totalTvaCents: a.total_tva_cents,
      totalTtcCents: a.total_ttc_cents,
      vat: a.vat_breakdown,
    },
    contract: {
      quoteTtcCents: contract.quote_ttc_cents,
      signedAmendmentsTtcCents: contract.signed_amendments_ttc_cents,
      beforeTtcCents: contract.before_ttc_cents,
      afterTtcCents: contract.after_ttc_cents,
    },
  };
}

/** « avenant-apercu.pdf » pour un brouillon, sinon « DEVIS-2026-0041-avenant-1.pdf ». */
export function amendmentPdfFilename(data: AmendmentPdfData): string {
  if (data.preview || data.number === null) return "avenant-apercu.pdf";
  return `${data.quote.numero ?? "devis"}-avenant-${data.number}.pdf`;
}

/** Entreprise, devis et numéro de l'avenant pour l'annexe de rétractation (signature sur place). */
export function withdrawalDataFromAmendment(doc: AmendmentDocument): WithdrawalData {
  const i = doc.issuer;
  return {
    issuer: {
      name: i.nom_commercial || i.raison_sociale || "",
      addressLines: [i.adresse_ligne, [i.code_postal, i.commune].filter(Boolean).join(" ")].filter(
        (l): l is string => Boolean(l),
      ),
      email: i.email,
    },
    quoteNumero: doc.quote.numero,
    amendmentNumber: doc.amendment.number,
  };
}
