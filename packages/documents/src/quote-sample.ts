/**
 * Devis d'exemple des réglages de devis (lot 116, F-307) : l'entreprise réelle de l'artisan et
 * ses réglages, des lignes et un client fictifs. Sans pdf-lib : partagé par le site et l'appli.
 */
import type { DocumentStyle } from "../../core/src/document-style.ts";
import {
  lineTotalHtCents,
  paymentSchedule,
  quoteTotals,
  quoteValidUntil,
} from "../../core/src/quote.ts";
import { retentionOf, type QuoteRetention } from "../../core/src/retention.ts";
import type { QuotePdfData } from "./quote-model.ts";

/** Lignes fictives : 4 546,00 € HT en deux parties, une page avec le « Bon pour accord ». */
const SAMPLE_LINES = [
  ["Cloisons et doublage", "Cloison 72/48 avec isolant acoustique", 18_000, "m2", 5200],
  ["Cloisons et doublage", "Doublage isolant PSE 100 mm", 24_000, "m2", 4600],
  ["Cloisons et doublage", "Bloc-porte postformé 83 cm", 1000, "u", 38_500],
  ["Faux plafond", "Faux plafond BA13 sur ossature", 32_000, "m2", 4800],
  ["Faux plafond", "Corniche lumineuse en plâtre", 9000, "ml", 6500],
] as const;

export const SAMPLE_QUOTE_TEXTS = {
  numero: "DEVIS-2026-0041",
  client: { name: "Hélène Garcia", addressLines: ["8 rue Pastorelli", "06000 Nice"] },
  site: { title: "Rénovation du séjour", addressLines: ["8 rue Pastorelli, 06000 Nice"] },
  duration: "8 jours ouvrés",
} as const;

export type QuoteSampleSettings = {
  issuer: QuotePdfData["issuer"];
  /** Taux proposé ; null (« selon la ligne ») : 10 % sur l'exemple. */
  vatBp: number | null;
  validityDays: number;
  note: string;
  depositPercent: number;
  startPercent: number;
  style: DocumentStyle;
  /** Retenue de garantie par défaut (F-308) : absente ou null, rien sur l'exemple. */
  retention?: QuoteRetention;
  /** Date du jour (AAAA-MM-JJ) : émission, et début des travaux trois semaines plus tard. */
  today: string;
};

/** Total TTC de l'exemple, pour l'échéancier chiffré des réglages. */
export const SAMPLE_QUOTE_TTC_CENTS = 500_060;

export function sampleQuoteData(s: QuoteSampleSettings): QuotePdfData {
  const rate = s.issuer.vatExempt ? 0 : (s.vatBp ?? 1000);
  const lines = SAMPLE_LINES.map(([section, designation, quantityMilli, unit, price]) => ({
    type: "autre" as const,
    designation,
    description: null,
    quantityMilli,
    unit,
    unitPriceHtCents: price,
    vatRateBp: rate,
    totalHtCents: lineTotalHtCents(quantityMilli, price),
    section,
  }));
  const totals = quoteTotals(lines);
  return {
    preview: false,
    numero: SAMPLE_QUOTE_TEXTS.numero,
    issuedOn: s.today,
    validUntil: quoteValidUntil(s.today, s.validityDays),
    validityDays: s.validityDays,
    issuer: s.issuer,
    client: {
      ...SAMPLE_QUOTE_TEXTS.client,
      addressLines: [...SAMPLE_QUOTE_TEXTS.client.addressLines],
    },
    site: { ...SAMPLE_QUOTE_TEXTS.site, addressLines: [...SAMPLE_QUOTE_TEXTS.site.addressLines] },
    startDate: quoteValidUntil(s.today, 21),
    duration: SAMPLE_QUOTE_TEXTS.duration,
    note: s.note,
    schedule: paymentSchedule(totals.totalTtcCents, s.depositPercent, s.startPercent),
    lines,
    totals,
    style: s.style,
    ...(s.retention
      ? {
          retention:
            s.retention.mode === "caution"
              ? { mode: "caution" as const }
              : {
                  mode: "retenue" as const,
                  percent: s.retention.percent,
                  amountCents: retentionOf(totals.totalTtcCents, s.retention.percent),
                },
        }
      : {}),
  };
}
