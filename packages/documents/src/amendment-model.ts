/**
 * Contenu de l'avenant (lot 112 F1, F-295, ADR 0488), commun au PDF et à l'aperçu web : textes et
 * montants mis en forme, testés à part du dessin. Un avenant s'ajoute au devis signé sans le
 * modifier : lignes en plus (plus-values) et en moins (moins-values), montants signés, total du
 * chantier avant et après.
 * TODO(legal) : mentions obligatoires d'un avenant (référence au devis, ce qui change, nouveau
 * prix, nouveau délai) à faire valider par l'avocate ; pas de mention « reçu avant l'exécution des
 * travaux » tant qu'elle n'est pas confirmée pour un avenant (travaux commencés avant signature).
 */
import type { DocumentStyle } from "../../core/src/document-style.ts";
import type { QuoteLineType, QuoteUnit } from "../../core/src/quote.ts";
import { dateLong, money, quantity, unit, vatRate, winAnsi, winAnsiLines } from "./format.ts";
import {
  QUOTE_TEXTS,
  insuranceLine,
  issuerLines,
  issuerParts,
  type Issuer,
  type IssuerParts,
} from "./quote-model.ts";

export type AmendmentPdfData = {
  /** Modèle et couleur (lot 116, ADR 0499) ; absent : Classique bleu. */
  style?: DocumentStyle;
  /** Brouillon : filigrane « APERÇU », numéro attribué à l'envoi. */
  preview: boolean;
  number: number | null;
  /** Date de l'avenant (AAAA-MM-JJ). */
  issuedOn: string;
  quote: { numero: string | null; signedOn: string | null; totalTtcCents: number };
  issuer: Issuer;
  client: { name: string; addressLines: string[] };
  site: { title: string; addressLines: string[] };
  /** Jours de travaux en plus (positif) ou en moins (négatif). */
  extraDays: number;
  /**
   * Paiement (lot 112 F2) : ajouté au solde (par défaut), ou acompte à la signature et le reste au
   * solde. Absent : ajouté au solde.
   */
  payment?:
    | { mode: "solde" }
    | { mode: "acompte"; depositPercent: number; depositCents: number; toBalanceCents: number };
  lines: {
    direction: "plus" | "moins";
    type: QuoteLineType;
    designation: string;
    description: string | null;
    quantityMilli: number;
    unit: QuoteUnit;
    unitPriceHtCents: number;
    vatRateBp: number;
    /** Toujours positif ; le sens porte le signe. */
    totalHtCents: number;
  }[];
  /** Totaux signés (négatifs pour une moins-value), TVA par taux signée. */
  totals: {
    plusHtCents: number;
    moinsHtCents: number;
    totalHtCents: number;
    totalTvaCents: number;
    totalTtcCents: number;
    vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  };
  /** Total du chantier TTC : devis signé, avenants déjà signés, avant et après cet avenant. */
  contract: {
    quoteTtcCents: number;
    signedAmendmentsTtcCents: number;
    beforeTtcCents: number;
    afterTtcCents: number;
  };
};

export type AmendmentDocumentModel = {
  title: string;
  numberLine: string;
  quoteLine: string;
  dateLine: string;
  issuerName: string;
  vatExempt: boolean;
  issuerLines: string[];
  issuerParts: IssuerParts;
  clientLines: string[];
  siteLines: string[];
  subjectLine: string;
  insuranceLine: string;
  rows: {
    direction: "plus" | "moins";
    kind: string;
    designation: string;
    description: string | null;
    quantity: string;
    unit: string;
    unitPrice: string;
    vat: string;
    total: string;
  }[];
  totals: [label: string, value: string][];
  /** Le chantier avant et après : titre puis lignes, la dernière est le nouveau total. */
  contractTitle: string;
  contract: [label: string, value: string][];
  planningLine: string | null;
  paymentLine: string;
  mentions: string[];
  footer: string;
  confidential: string | null;
};

export const AMENDMENT_TEXTS = {
  title: "AVENANT",
  number: (n: number) => `N° ${n}`,
  numberPreview: "Aperçu : numéro attribué à l'envoi",
  quote: (numero: string | null, signedOn: string | null) =>
    `Au devis${numero ? ` n° ${numero}` : ""}${signedOn ? ` signé le ${signedOn}` : ""}`,
  date: (d: string) => `Date : ${d}`,
  columns: {
    kind: "Type",
    designation: "Désignation",
    quantity: "Qté",
    unit: "Unité",
    unitPrice: "PU HT",
    vat: "TVA",
    total: "Total HT",
  },
  plus: "Plus-value",
  moins: "Moins-value",
  plusHt: "Plus-values HT",
  moinsHt: "Moins-values HT",
  totalHt: "Avenant HT",
  vatLine: (rate: string) => `TVA ${rate}`,
  totalTtc: "Avenant TTC",
  totalNet: "Avenant net",
  contractTitle: (exempt: boolean) =>
    exempt ? "Le chantier, avant et après" : "Le chantier, avant et après (TTC)",
  contractQuote: (numero: string | null) => (numero ? `Devis signé ${numero}` : "Devis signé"),
  contractSigned: "Avenants déjà signés",
  contractThis: (n: number | null) => (n ? `Avenant n° ${n}` : "Cet avenant"),
  contractAfter: "Nouveau total du chantier",
  planning: (days: number) =>
    days > 0
      ? `Effet sur le planning : ${days === 1 ? "1 jour" : `${days} jours`} de travaux en plus.`
      : `Effet sur le planning : ${days === -1 ? "1 jour" : `${-days} jours`} de travaux en moins.`,
  payment: "Paiement : ajouté au solde, à la réception des travaux.",
  // Lot 112 F2. TODO(legal) : acompte d'un avenant signé hors établissement (délai de rétractation,
  // article L221-10 du Code de la consommation), même avertissement que l'acompte du devis.
  paymentDeposit: (percent: number, deposit: string, rest: string) =>
    `Paiement : acompte de ${percent} % à la signature (${deposit}), le reste (${rest}) ajouté au solde, à la réception des travaux.`,
  unchanged: "Les autres lignes et conditions du devis restent inchangées.",
  footer: (name: string, siret: string | null) =>
    `${name}${siret ? ` · SIRET ${siret}` : ""} · Avenant établi avec MENAO`,
};
const T = AMENDMENT_TEXTS;

/** Montant signé : « + 312,00 € », « – 260,00 € » (tiret demi-cadratin : pas de signe moins en WinAnsi). */
export function signedMoney(cents: number): string {
  if (cents === 0) return money(0);
  return winAnsi(`${cents < 0 ? "\u2013" : "+"}\u00a0${money(Math.abs(cents))}`);
}

/** Contenu de l'avenant (textes et montants mis en forme), indépendant du dessin. */
export function amendmentDocumentModel(d: AmendmentPdfData): AmendmentDocumentModel {
  // Comme le devis : jamais la mention de franchise sur un avenant qui compte de la TVA.
  const issuer = { ...d.issuer, vatExempt: d.issuer.vatExempt && d.totals.totalTvaCents === 0 };
  const exempt = issuer.vatExempt;
  const reduced = d.lines.some((l) => l.vatRateBp === 550 || l.vatRateBp === 1000);
  const t = d.totals;
  const c = d.contract;
  return {
    title: T.title,
    numberLine: d.preview || d.number === null ? T.numberPreview : T.number(d.number),
    quoteLine: winAnsi(
      T.quote(d.quote.numero, d.quote.signedOn ? dateLong(d.quote.signedOn) : null),
    ),
    dateLine: T.date(dateLong(d.issuedOn)),
    issuerName: winAnsi(issuer.name),
    vatExempt: exempt,
    issuerLines: issuerLines(issuer),
    issuerParts: issuerParts(issuer),
    clientLines: [d.client.name, ...d.client.addressLines].filter(Boolean).map(winAnsi),
    siteLines: d.site.addressLines.map(winAnsi),
    subjectLine: winAnsi(QUOTE_TEXTS.subject(d.site.title)),
    insuranceLine: insuranceLine(issuer),
    rows: d.lines.map((l) => {
      const sign = l.direction === "moins" ? -1 : 1;
      return {
        direction: l.direction,
        kind: winAnsi(l.direction === "moins" ? T.moins : T.plus),
        designation: winAnsi(l.designation),
        description: l.description?.trim() ? winAnsiLines(l.description.trim()) : null,
        quantity: winAnsi(`${sign < 0 ? "\u2013" : "+"}${quantity(l.quantityMilli)}`),
        unit: unit(l.unit),
        unitPrice: money(l.unitPriceHtCents),
        vat: exempt ? "-" : vatRate(l.vatRateBp),
        total: signedMoney(sign * l.totalHtCents),
      };
    }),
    totals: [
      ...(t.plusHtCents > 0 ? [[T.plusHt, signedMoney(t.plusHtCents)] as [string, string]] : []),
      ...(t.moinsHtCents > 0
        ? [[T.moinsHt, signedMoney(-t.moinsHtCents)] as [string, string]]
        : []),
      ...(exempt
        ? ([[T.totalNet, signedMoney(t.totalTtcCents)]] as [string, string][])
        : ([
            [T.totalHt, signedMoney(t.totalHtCents)],
            ...t.vat.map((v) => [winAnsi(T.vatLine(vatRate(v.rateBp))), signedMoney(v.tvaCents)]),
            [T.totalTtc, signedMoney(t.totalTtcCents)],
          ] as [string, string][])),
    ],
    contractTitle: winAnsi(T.contractTitle(exempt)),
    contract: [
      [winAnsi(T.contractQuote(d.quote.numero)), money(c.quoteTtcCents)],
      ...(c.signedAmendmentsTtcCents !== 0
        ? [[winAnsi(T.contractSigned), signedMoney(c.signedAmendmentsTtcCents)] as [string, string]]
        : []),
      [
        winAnsi(T.contractThis(d.preview ? null : d.number)),
        signedMoney(c.afterTtcCents - c.beforeTtcCents),
      ],
      [winAnsi(T.contractAfter), money(c.afterTtcCents)],
    ],
    planningLine: d.extraDays ? winAnsi(T.planning(d.extraDays)) : null,
    paymentLine: winAnsi(
      d.payment?.mode === "acompte"
        ? T.paymentDeposit(
            d.payment.depositPercent,
            money(d.payment.depositCents),
            money(d.payment.toBalanceCents),
          )
        : T.payment,
    ),
    mentions: [
      T.unchanged,
      ...(exempt ? [QUOTE_TEXTS.vatExempt] : reduced ? [QUOTE_TEXTS.reducedVat] : []),
    ].map(winAnsi),
    footer: winAnsi(T.footer(issuer.name, issuer.siret)),
    confidential: d.preview ? null : winAnsi(QUOTE_TEXTS.confidential(d.client.name)),
  };
}
