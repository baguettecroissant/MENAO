/**
 * Données renvoyées par la fonction SQL invoice_document (noms de la base) → données de la
 * facture. Partagé par l'Edge Function generate-pdf et le web (ADR 0024).
 */
import { documentStyle } from "../../core/src/document-style.ts";
import type { VatPart } from "../../core/src/invoice.ts";
import type { QuoteUnit } from "../../core/src/quote.ts";
import type { AmendmentDocument } from "./amendment-data.ts";
import { money, quantity, unit, vatRate, winAnsi } from "./format.ts";
import type {
  InvoiceKind,
  InvoiceLine,
  InvoicePdfData,
  InvoiceRetention,
} from "./invoice-model.ts";
import { addressLines, issuerData, partiesData, type QuoteDocument } from "./quote-data.ts";

export type InvoiceDocument = {
  invoice: {
    id: string;
    artisan_id: string;
    numero: string;
    kind: InvoiceKind;
    issued_on: string;
    paid_on: string | null;
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    vat_breakdown: VatPart[];
    /** Règlement noté par l'entreprise (lot 111 C1) ; absent pour un paiement en ligne. */
    payment?: { method?: string; reference?: string };
    /** Facture libre (lot 111 C2a) : objet et échéance si elle reste à régler. */
    title?: string;
    due_on?: string | null;
    /** IBAN du responsable, figé à l'émission d'une facture à régler (lot 113, ADR 0491). */
    iban?: string | null;
    /** Avoir (lot 111 C2a) : motif et facture annulée. */
    reason?: string;
    credited?: { id: string; numero: string; issued_on: string; total_ttc_cents: number };
    /** Avoir de trop-perçu après un avenant (lot 112 F2) : remboursement dû au client. */
    overpayment?: boolean;
    /**
     * Avoir de trop-perçu (F-297) : « a_rembourser » si la facture créditée était payée ; null si
     * elle ne l'était pas (l'avoir réduit seulement ce qui reste dû). Absent : ancien document.
     */
    refund_status?: string | null;
    /** Nature de l'opération figée à l'émission (lot 118, ADR 0502). */
    operation_category?: "services" | "biens";
    /** Avoir créé après un remboursement fait dans Stripe (lot 118). */
    stripe_refund?: boolean;
    /** Retenue de garantie (lot 114, ADR 0492) figée à l'émission, ou caution bancaire. */
    retention?: {
      mode: "retenue" | "caution";
      percent?: number;
      cents?: number;
      cumulative_cents?: number;
      final?: boolean;
      base_cents?: number;
      release_on?: string;
    };
  };
  /**
   * Avenant de la facture (lot 112 F2) : facture d'acompte d'un avenant, ou avoir de trop-perçu
   * émis à sa signature.
   */
  amendment?: {
    id: string;
    number: number;
    signed_on: string | null;
    total_ht_cents?: number;
    total_tva_cents?: number;
    total_ttc_cents: number;
    deposit_percent?: number | null;
  };
  quote: {
    numero: string | null;
    total_ttc_cents?: number;
    deposit_percent?: number | null;
    /** Part réglée par cette facture d'acompte (factures émises depuis F-146). */
    tranche_percent?: number | null;
  };
  issuer: QuoteDocument["issuer"];
  /** Client du carnet (lot 111) : entreprise, SIREN et adresse de facturation, si renseignés. */
  client: QuoteDocument["client"] & {
    company?: string;
    siren?: string;
    vat_number?: string;
    adresse?: string;
    code_postal?: string;
    ville_nom?: string;
  };
  chantier: QuoteDocument["chantier"];
  /** Facture de solde : lignes du devis ; facture libre : ses lignes. */
  lines?: FreeOrQuoteLine[];
  quote_totals?: {
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    vat_breakdown: VatPart[];
  };
  deposits?: {
    numero: string;
    kind?: InvoiceKind;
    paid_on: string | null;
    /** Négatif pour un avoir de trop-perçu (rendu au client, rajouté au reste). */
    total_ttc_cents: number;
    /** Numéro de l'avenant : acompte d'avenant ou avoir de trop-perçu (lot 112 F2). */
    avenant?: number | null;
  }[];
  /** Facture de situation (lot 111 C2b) : numéro, avancement par partie, travaux faits. */
  situation?: {
    number: number;
    rows: {
      title: string | null;
      ht_cents: number;
      previous_percent: number;
      percent: number;
      period_ht_cents: number;
    }[];
    work_ht_cents: number;
    work_percent: number;
    /** Avenants signés (lot 112 F2) : une partie par avenant ; absent sur les situations d'avant. */
    amendments?: {
      id: string;
      key: string;
      number: number;
      signed_on: string | null;
      /** Plus-values HT de l'avenant (marché de sa partie). */
      ht_cents: number;
      previous_percent: number;
      percent: number;
      period_ht_cents: number;
      work_ht_cents: number;
      moins_ht_cents: number;
      /** Moins-values déduites par cette situation (en entier, la première après la signature). */
      moins_period_ht_cents: number;
      deposit_ttc_cents: number;
    }[];
    moins_period_ht_cents?: number;
    amendment_deposits_ttc_cents?: number;
    /** Suivie poste par poste (F-416) : chaque poste, dans l'ordre du devis. */
    lines?: {
      section: string | null;
      designation: string;
      quantity_milli: number;
      unit: QuoteUnit;
      unit_label: string | null;
      unit_price_ht_cents: number;
      ht_cents: number;
      percent: number;
      work_ht_cents: number;
      previous_ht_cents: number;
    }[];
  };
  /**
   * Facture de solde avec avenants signés (lot 112 F1, ADR 0488) : chaque avenant (montants
   * signés, lignes figées à l'envoi) et le total des travaux (devis + avenants).
   */
  amendments?: {
    numero: number;
    signed_on: string | null;
    total_ht_cents: number;
    total_tva_cents: number;
    total_ttc_cents: number;
    lines?: AmendmentDocument["amendment"]["lines"] | null;
  }[];
  contract_total_ttc_cents?: number;
  /** Date de signature du devis (AAAA-MM-JJ), si la base la donne. */
  quote_signed_on?: string | null;
  /** PDF conservé tel qu'émis, s'il a déjà été produit. */
  pdf_path?: string | null;
};

/** Ligne d'une facture de solde (devis) ou d'une facture libre (sans type ni description). */
type FreeOrQuoteLine = Partial<QuoteDocument["lines"][number]> &
  Pick<
    QuoteDocument["lines"][number],
    | "designation"
    | "quantity_milli"
    | "unit"
    | "unit_price_ht_cents"
    | "vat_rate_bp"
    | "total_ht_cents"
  >;

export function invoicePdfData(doc: InvoiceDocument): InvoicePdfData {
  const { invoice, quote } = doc;
  const parties = partiesData(doc.client, doc.chantier);
  // Client du carnet : raison sociale, adresse de facturation et SIREN (lot 111).
  const street = doc.client.adresse?.trim() || null;
  const city = [doc.client.code_postal, doc.client.ville_nom].filter(Boolean).join(" ");
  const billing =
    street && !/\d{5}/.test(street)
      ? [street, ...(city ? [city] : [])]
      : addressLines(street, doc.client.code_postal ?? null, doc.client.ville_nom ?? null);
  const person = [doc.client.first_name, doc.client.last_name].filter(Boolean).join(" ");
  const client = {
    name: doc.client.company || parties.client.name,
    addressLines: [
      ...(doc.client.company && person ? [person] : []),
      ...(billing.length > 0 ? billing : parties.client.addressLines),
      ...(doc.client.siren ? [`SIREN ${doc.client.siren}`] : []),
      // Numéro de TVA du client professionnel (lot 118, ADR 0502).
      ...(doc.client.vat_number ? [`TVA ${doc.client.vat_number}`] : []),
    ],
  };
  return {
    kind: invoice.kind,
    numero: invoice.numero,
    issuedOn: invoice.issued_on,
    paidOn: invoice.paid_on,
    paymentMethod: invoice.payment?.method ?? null,
    dueOn: invoice.due_on ?? null,
    iban: invoice.iban ?? null,
    reason: invoice.reason ?? null,
    credited: invoice.credited
      ? { numero: invoice.credited.numero, issuedOn: invoice.credited.issued_on }
      : null,
    ...(doc.amendment &&
    (invoice.kind === "acompte_avenant" || (invoice.kind === "avoir" && invoice.overpayment))
      ? {
          amendment: {
            number: doc.amendment.number,
            signedOn: doc.amendment.signed_on,
            totalTtcCents: doc.amendment.total_ttc_cents,
            depositPercent: doc.amendment.deposit_percent ?? null,
            overpayment: invoice.kind === "avoir",
            // Rien à rembourser quand la facture créditée n'était pas payée (F-297).
            refund: invoice.kind === "avoir" && invoice.refund_status !== null,
          },
        }
      : {}),
    quote: {
      numero: quote.numero,
      totalTtcCents: quote.total_ttc_cents ?? invoice.total_ttc_cents,
      depositPercent: quote.deposit_percent ?? null,
      tranchePercent: quote.tranche_percent ?? null,
    },
    issuer: issuerData(doc.issuer, invoice.issued_on),
    style: documentStyle(doc.issuer.doc_style),
    client,
    site: parties.site,
    vat: invoice.vat_breakdown,
    totals: {
      totalHtCents: invoice.total_ht_cents,
      totalTvaCents: invoice.total_tva_cents,
      totalTtcCents: invoice.total_ttc_cents,
    },
    ...(invoice.retention ? { retention: invoiceRetention(invoice.retention) } : {}),
    ...(invoice.operation_category === "biens" ? { operationCategory: "biens" as const } : {}),
    ...(invoice.kind === "situation" && doc.situation
      ? {
          situation: {
            number: doc.situation.number,
            rows: doc.situation.rows.map((r) => ({
              title: r.title,
              previousPercent: r.previous_percent,
              percent: r.percent,
              periodHtCents: r.period_ht_cents,
            })),
            workHtCents: doc.situation.work_ht_cents,
            workPercent: doc.situation.work_percent,
            ...(doc.situation.amendments?.length
              ? {
                  amendments: doc.situation.amendments.map((a) => ({
                    number: a.number,
                    signedOn: a.signed_on,
                    htCents: a.ht_cents,
                    previousPercent: a.previous_percent,
                    percent: a.percent,
                    periodHtCents: a.period_ht_cents,
                    workHtCents: a.work_ht_cents,
                    moinsHtCents: a.moins_ht_cents,
                    moinsPeriodHtCents: a.moins_period_ht_cents,
                  })),
                }
              : {}),
            ...(doc.situation.lines?.length
              ? {
                  lines: doc.situation.lines.map((l) => ({
                    section: l.section,
                    designation: l.designation,
                    quantityMilli: l.quantity_milli,
                    unit: l.unit,
                    unitLabel: l.unit_label,
                    unitPriceHtCents: l.unit_price_ht_cents,
                    htCents: l.ht_cents,
                    percent: l.percent,
                    workHtCents: l.work_ht_cents,
                    previousHtCents: l.previous_ht_cents,
                  })),
                }
              : {}),
          },
        }
      : {}),
    ...(doc.lines && doc.quote_totals
      ? {
          lines: balanceLines(doc.lines, doc.quote_totals.total_ht_cents),
          quoteTotals: {
            totalHtCents: doc.quote_totals.total_ht_cents,
            totalTvaCents: doc.quote_totals.total_tva_cents,
            totalTtcCents: doc.quote_totals.total_ttc_cents,
            vat: doc.quote_totals.vat_breakdown,
          },
          deposits: (doc.deposits ?? []).map((dep) => ({
            numero: dep.numero,
            ...(dep.kind ? { kind: dep.kind } : {}),
            paidOn: dep.paid_on,
            totalTtcCents: dep.total_ttc_cents,
            ...(dep.avenant ? { amendmentNumber: dep.avenant } : {}),
          })),
          ...(invoice.kind === "solde" && doc.amendments?.length
            ? {
                quoteSignedOn: doc.quote_signed_on ?? null,
                amendments: doc.amendments.map((a) => ({
                  number: a.numero,
                  signedOn: a.signed_on,
                  totalHtCents: a.total_ht_cents,
                  totalTtcCents: a.total_ttc_cents,
                  lines: amendmentRows(a.numero, a.lines ?? null, a.total_ht_cents),
                })),
                contractTotalTtcCents:
                  doc.contract_total_ttc_cents ??
                  doc.quote_totals.total_ttc_cents +
                    doc.amendments.reduce((sum, a) => sum + a.total_ttc_cents, 0),
              }
            : {}),
        }
      : invoice.kind === "libre" && doc.lines
        ? {
            lines: balanceLines(
              doc.lines,
              doc.lines.reduce((sum, l) => sum + (l.is_option ? 0 : l.total_ht_cents), 0),
            ),
          }
        : {}),
  };
}

/** Retenue de garantie de la facture (lot 114) : retenue figée ou caution bancaire. */
function invoiceRetention(
  r: NonNullable<InvoiceDocument["invoice"]["retention"]>,
): InvoiceRetention | null {
  if (r.mode === "caution") return { mode: "caution" };
  if (!r.percent) return null;
  return {
    mode: "retenue",
    percent: r.percent,
    cents: r.cents ?? 0,
    cumulativeCents: r.cumulative_cents ?? r.cents ?? 0,
    final: r.final ?? false,
    baseCents: r.base_cents ?? null,
    releaseOn: r.release_on ?? null,
  };
}

export const invoicePdfFilename = (data: InvoicePdfData) => `${data.numero}.pdf`;

/**
 * Lignes de la facture de solde (lot 111) : les options ne sont pas facturées ; une remise du devis
 * (écart entre les lignes et le total HT du devis) apparaît comme une ligne « Remise ».
 */
function balanceLines(lines: readonly FreeOrQuoteLine[], quoteHtCents: number) {
  const billed = lines.filter((l) => !l.is_option);
  const rows: InvoiceLine[] = billed.map((l) => ({
    designation: l.designation,
    detail: `${quantity(l.quantity_milli)} ${l.unit_label ?? unit(l.unit)} × ${money(l.unit_price_ht_cents)} HT`,
    totalHtCents: l.total_ht_cents,
    cells: lineCells(l),
    ...(l.description ? { description: l.description } : {}),
    ...(l.section ? { section: l.section } : {}),
  }));
  const discount = billed.reduce((sum, l) => sum + l.total_ht_cents, 0) - quoteHtCents;
  if (discount > 0) rows.push({ designation: "Remise", detail: "", totalHtCents: -discount });
  return rows;
}

/**
 * Lignes d'un avenant sur la facture de solde, montants HT signés ; sans lignes (avenant figé
 * avant leur reprise), une ligne « Avenant n° N » au total HT.
 */
function amendmentRows(
  number: number,
  lines: AmendmentDocument["amendment"]["lines"] | null,
  totalHtCents: number,
): InvoiceLine[] {
  if (!lines?.length) return [{ designation: `Avenant n° ${number}`, detail: "", totalHtCents }];
  return lines.map((l) => ({
    designation: `Avenant n° ${number}, ${l.direction === "moins" ? "moins-value" : "plus-value"} : ${l.designation}`,
    detail: `${quantity(l.quantity_milli)} ${unit(l.unit)} × ${money(l.unit_price_ht_cents)} HT`,
    totalHtCents: l.direction === "moins" ? -l.total_ht_cents : l.total_ht_cents,
    cells: lineCells(l),
  }));
}

/** Quantité, unité, prix unitaire et TVA de la ligne : mêmes colonnes que sur le devis (F-377). */
function lineCells(
  l: Pick<FreeOrQuoteLine, "quantity_milli" | "unit" | "unit_price_ht_cents" | "vat_rate_bp"> & {
    unit_label?: string | null | undefined;
  },
): NonNullable<InvoiceLine["cells"]> {
  return {
    quantity: quantity(l.quantity_milli),
    unit: l.unit_label ? winAnsi(l.unit_label) : unit(l.unit),
    unitPrice: money(l.unit_price_ht_cents),
    vat: vatRate(l.vat_rate_bp),
  };
}
