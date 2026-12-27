/**
 * Contenu des factures (F-35), au nom de l'artisan (MENAO est l'outil), testé à part du dessin.
 * Mentions de F-20, plus le devis de référence, la date de paiement et le montant déjà réglé.
 * Facture de solde : lignes du devis, totaux des travaux, acomptes déduits, puis le solde. Le
 * paiement au démarrage des travaux (F-146) est une facture d'acompte.
 * TODO(legal) : mentions obligatoires (dont celles de la réforme de la facturation électronique)
 * à faire valider par l'expert-comptable.
 * TODO(legal) (F-269, point P2-56) : facture finale après des factures d'acompte : intitulé
 * (« Facture de solde » ou « facture définitive »), rappel de chaque facture d'acompte (numéro,
 * montant TTC, déjà fait dans `balanceTotals`) et ventilation de la TVA déjà facturée, à faire
 * confirmer par l'expert-comptable.
 * Avenants signés (lot 112 F1, ADR 0488) : la facture de solde reprend le devis signé, chaque
 * avenant (± TTC) et le total des travaux, puis les déductions habituelles.
 * TODO(legal) (lot 112 F1) : présentation d'une facture de solde après avenants (rappel de chaque
 * avenant, ventilation de la TVA des travaux par taux) à faire confirmer par l'expert-comptable.
 * Lot 112 F2 (ADR 0489) : facture d'acompte d'un avenant (« Avenant n° X au DEVIS-… »), avoir de
 * trop-perçu après un avenant en moins, situations avec une partie par avenant signé, facture de
 * solde qui déduit les acomptes d'avenant et rajoute les avoirs de trop-perçu (remboursés à part).
 * TODO(legal) (lot 112 F2) : mentions de l'avoir de trop-perçu (motif, remboursement, délai) et
 * présentation d'une situation avec avenants, à faire valider par l'expert-comptable.
 * Retenue de garantie (lot 114, ADR 0492) : la facture garde son total ; la retenue figée à
 * l'émission est déduite après le total, puis « Net à payer » (dernière ligne) et une mention de la
 * retenue cumulée, ou totale au solde. Caution bancaire : simple mention.
 * TODO(legal) (lot 114) : présentation de la retenue sur la facture, mention de la caution de
 * substitution et délai de libération (loi du 16 juillet 1971), à faire valider.
 */
import type { DocumentStyle } from "../../core/src/document-style.ts";
import type { QuoteUnit } from "../../core/src/quote.ts";
import type { OperationCategory } from "../../core/src/vat-regime.ts";
import { dateLong, money, vatRate, winAnsi, winAnsiLines } from "./format.ts";
import {
  QUOTE_TEXTS,
  insuranceLine,
  issuerLines,
  issuerParts,
  rowsBySection,
  type DocumentRow,
  type Issuer,
  type IssuerParts,
} from "./quote-model.ts";

export type InvoiceKind =
  "acompte" | "solde" | "demarrage" | "libre" | "avoir" | "situation" | "acompte_avenant";

/** Ligne d'une facture libre ou de solde. */
export type InvoiceLine = {
  designation: string;
  /** Quantité et prix en une phrase (« 4 u × 75,00 € HT »), pour l'affichage à l'écran. */
  detail: string;
  totalHtCents: number;
  /** Mêmes colonnes que le devis sur le PDF (F-377) ; absentes d'une remise ou d'un total. */
  cells?: { quantity: string; unit: string; unitPrice: string; vat: string };
  description?: string;
  section?: string;
};

export type InvoicePdfData = {
  /** Modèle et couleur (lot 116, ADR 0499) ; absent : Classique bleu. */
  style?: DocumentStyle;
  kind: InvoiceKind;
  numero: string;
  /** Dates AAAA-MM-JJ. */
  issuedOn: string;
  paidOn: string | null;
  /** Règlement noté par l'entreprise (virement, chèque…) ; null pour un paiement en ligne. */
  paymentMethod?: string | null;
  /** Facture libre à régler (lot 111 C2a) : échéance. */
  dueOn?: string | null;
  /** Facture à régler (lot 113) : IBAN de l'entreprise, pour un virement. */
  iban?: string | null;
  /** Avoir (lot 111 C2a) : motif et facture annulée. */
  reason?: string | null;
  credited?: { numero: string; issuedOn: string } | null;
  /**
   * Avenant (lot 112 F2) : facture d'acompte de l'avenant, ou avoir de trop-perçu émis à sa
   * signature (`overpayment`).
   */
  amendment?: {
    number: number;
    signedOn: string | null;
    /** TTC signé de l'avenant (négatif pour une moins-value). */
    totalTtcCents: number;
    depositPercent: number | null;
    overpayment: boolean;
    /** Avoir de trop-perçu : remboursé au client (facture créditée payée), sinon déduit (F-297). */
    refund?: boolean;
  } | null;
  quote: {
    numero: string | null;
    totalTtcCents: number;
    depositPercent: number | null;
    /** Part de l'échéancier réglée par cette facture d'acompte (acompte ou démarrage). */
    tranchePercent?: number | null;
  };
  issuer: Issuer;
  client: { name: string; addressLines: string[] };
  site: { title: string; addressLines: string[] };
  vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  totals: { totalHtCents: number; totalTvaCents: number; totalTtcCents: number };
  /** Facture de solde : lignes et totaux du devis, acomptes déjà facturés ; facture libre : ses lignes. */
  lines?: InvoiceLine[];
  quoteTotals?: {
    totalHtCents: number;
    totalTvaCents: number;
    totalTtcCents: number;
    vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  };
  deposits?: {
    numero: string;
    kind?: InvoiceKind;
    paidOn: string | null;
    /** Négatif pour un avoir de trop-perçu (rendu au client, rajouté au reste). */
    totalTtcCents: number;
    /** Acompte d'avenant ou avoir de trop-perçu (lot 112 F2) : numéro de l'avenant. */
    amendmentNumber?: number;
  }[];
  /** Facture de solde avec avenants signés (lot 112 F1) : date de signature du devis, si connue. */
  quoteSignedOn?: string | null;
  /** Avenants signés, montants signés (négatifs pour une moins-value) ; lignes HT signées. */
  amendments?: {
    number: number;
    signedOn: string | null;
    totalHtCents: number;
    totalTtcCents: number;
    lines: InvoiceLine[];
  }[];
  /** Total des travaux TTC : devis signé + avenants signés. */
  contractTotalTtcCents?: number;
  /** Facture de situation (lot 111 C2b). */
  situation?: {
    number: number;
    rows: {
      title: string | null;
      previousPercent: number;
      percent: number;
      periodHtCents: number;
    }[];
    workHtCents: number;
    workPercent: number;
    /** Avenants signés (lot 112 F2) : une partie par avenant, moins-values déduites en entier. */
    amendments?: {
      number: number;
      signedOn: string | null;
      htCents: number;
      previousPercent: number;
      percent: number;
      periodHtCents: number;
      /** Travaux de l'avenant faits à ce jour, HT. */
      workHtCents: number;
      /** Moins-values de l'avenant ; absent avant le tableau poste par poste. */
      moinsHtCents?: number;
      moinsPeriodHtCents: number;
    }[];
    /** Situation suivie poste par poste (F-416) : le tableau joint à la facture. */
    lines?: {
      section: string | null;
      designation: string;
      quantityMilli: number;
      unit: QuoteUnit;
      unitLabel?: string | null;
      unitPriceHtCents: number;
      htCents: number;
      percent: number;
      /** Fait à ce jour, puis fait aux situations précédentes. */
      workHtCents: number;
      previousHtCents: number;
    }[];
  };
  /** Retenue de garantie (lot 114) figée à l'émission, ou caution bancaire (simple mention). */
  retention?: InvoiceRetention | null;
  /** Nature de l'opération figée à l'émission (lot 118) ; absente : prestation de services. */
  operationCategory?: OperationCategory;
};

export type InvoiceRetention =
  | { mode: "caution" }
  | {
      mode: "retenue";
      percent: number;
      /** Retenue de cette facture. */
      cents: number;
      /** Retenue cumulée sur le chantier, cette facture comprise. */
      cumulativeCents: number;
      /** Facture de solde : la retenue atteint son total. */
      final: boolean;
      /** Solde : travaux TTC du chantier (base de la retenue) et date de libération. */
      baseCents: number | null;
      releaseOn: string | null;
    };

export type InvoiceDocumentModel = {
  title: string;
  numberLine: string;
  dateLine: string;
  quoteLine: string | null;
  issuerName: string;
  issuerLines: string[];
  issuerParts: IssuerParts;
  vatExempt: boolean;
  clientLines: string[];
  siteLines: string[];
  subjectLine: string;
  insuranceLine: string;
  rows: { designation: string; total: string }[];
  /** Facture libre ou de solde : lignes en colonnes, comme sur le devis (F-377) ; sinon null. */
  table: DocumentRow[] | null;
  totals: [label: string, value: string][];
  paymentLine: string | null;
  /** Facture à régler (lot 113) : coordonnées du virement, référence = numéro de facture. */
  transferLine: string | null;
  mentions: string[];
  footer: string;
};

export const INVOICE_TEXTS = {
  title: {
    acompte: "FACTURE D'ACOMPTE",
    demarrage: "FACTURE D'ACOMPTE",
    solde: "FACTURE DE SOLDE",
    libre: "FACTURE",
    situation: "FACTURE DE SITUATION",
    avoir: "AVOIR",
    acompte_avenant: "FACTURE D'ACOMPTE",
  } satisfies Record<InvoiceKind, string>,
  number: (n: string) => `N° ${n}`,
  date: (d: string) => `Date : ${d}`,
  quote: (n: string) => `Devis n° ${n}`,
  // Lot 112 F2 : référence de la facture d'acompte d'un avenant et de l'avoir de trop-perçu.
  amendmentQuote: (n: number, quote: string | null) =>
    `Avenant n° ${n}${quote ? ` au ${quote}` : ""}`,
  amendmentDepositLine: (
    percent: number | null,
    n: number,
    date: string | null,
    quote: string | null,
    total: string,
  ) =>
    `Acompte${percent ? ` de ${percent} %` : ""} sur l'avenant n° ${n}${date ? ` du ${date}` : ""}${quote ? ` au devis n° ${quote}` : ""} (montant de l'avenant TTC : ${total})`,
  overpaymentNote: (n: number, date: string | null) =>
    `Avoir émis après l'avenant n° ${n}${date ? ` signé le ${date}` : ""} : la moins-value dépasse ce qui restait à régler. Le trop-perçu est remboursé au client par l'entreprise.`,
  // F-297 : facture créditée pas encore payée, rien à rembourser.
  overpaymentDeductedNote: (n: number, date: string | null, credited: string | null) =>
    `Avoir émis après l'avenant n° ${n}${date ? ` signé le ${date}` : ""} : la moins-value dépasse ce qui restait à facturer. Son montant est déduit de ce qui reste dû sur la facture${credited ? ` n° ${credited}` : " citée"}.`,
  columns: { designation: "Désignation", total: "Total HT" },
  depositLine: (percent: number | null, quote: string | null, total: string) =>
    `Acompte${percent ? ` de ${percent} %` : ""} sur le devis${quote ? ` n° ${quote}` : ""} (montant total TTC : ${total})`,
  startLine: (percent: number | null, quote: string | null, total: string) =>
    `Acompte${percent ? ` de ${percent} %` : ""} au démarrage des travaux, sur le devis${quote ? ` n° ${quote}` : ""} (montant total TTC : ${total})`,
  totalHt: "Total HT",
  vatLine: (rate: string) => `TVA ${rate}`,
  totalTtc: "Total TTC",
  totalNet: "Total net",
  worksHt: "Total HT des travaux",
  worksTtc: "Total TTC des travaux",
  worksNet: "Total des travaux",
  // Lot 112 F1 : devis signé, avenants signés, total des travaux.
  signedQuote: (numero: string | null, date: string | null) =>
    `${numero ?? "Devis"}${date ? ` signé le ${date}` : " signé"}`,
  amendment: (n: number, date: string | null) =>
    `Avenant n° ${n}${date ? ` signé le ${date}` : " signé"}`,
  contractTtc: "Total des travaux TTC",
  depositDeducted: (numero: string) => `Acompte versé (facture ${numero})`,
  startDeducted: (numero: string) => `Acompte versé au démarrage (facture ${numero})`,
  amendmentDepositDeducted: (numero: string, n: number | null) =>
    `Acompte avenant${n ? ` n° ${n}` : ""} versé (facture ${numero})`,
  creditDeducted: (numero: string) => `Avoir ${numero}`,
  overpaymentAdded: (numero: string, n: number | null) =>
    `Avoir ${numero} : trop-perçu${n ? ` de l'avenant n° ${n}` : ""}, remboursé au client`,
  situationDeducted: (numero: string) => `Situation (facture ${numero})`,
  // Lot 111 C2b. TODO(legal) : mentions d'une facture de situation (expert-comptable).
  situationTitle: (n: number) => `FACTURE DE SITUATION N° ${n}`,
  situationRow: (title: string | null, before: number, now: number) =>
    `${title ?? "Travaux"} : avancement de ${before} % à ${now} %`,
  situationAdjustment: "Remise du devis et acomptes repris au prorata",
  situationWork: (amount: string, percent: number, withAmendments = false) =>
    `Travaux réalisés à ce jour : ${amount} HT, soit ${percent} % du ${withAmendments ? "devis et des avenants signés" : "devis"}.`,
  // Lot 112 F2 : une partie par avenant signé, moins-values déduites en entier.
  situationAmendmentRow: (
    n: number,
    date: string | null,
    before: number,
    now: number,
    done: string,
    market: string,
  ) =>
    `Avenant n° ${n}${date ? ` du ${date}` : ""} : avancement de ${before} % à ${now} % (fait : ${done} HT sur ${market} HT)`,
  situationAmendmentMoins: (n: number, date: string | null) =>
    `Avenant n° ${n}${date ? ` du ${date}` : ""} : moins-values déduites`,
  situationDetailed: "Détail poste par poste : voir le tableau joint, pages suivantes.",
  situationNote: "Le montant de cette situation sera déduit de la facture de solde.",
  balanceHt: "Solde HT",
  balanceVat: (rate: string) => `TVA ${rate} sur le solde`,
  balanceTtc: "Solde TTC",
  balanceNet: "Solde net",
  // Tiret demi-cadratin : le signe moins n'existe pas en WinAnsi (polices standard du PDF).
  deducted: (amount: string) => `\u2013 ${amount}`,
  // Lot 114 (ADR 0492) : retenue de garantie.
  retention: (percent: number) => `Retenue de garantie ${percent} % des travaux facturés`,
  retentionComplement: "Retenue de garantie, complément",
  netToPay: "Net à payer",
  retentionCumulative: (amount: string) =>
    `Retenue de garantie cumulée : ${amount}, libérable un an après la réception des travaux.`,
  retentionTotal: (amount: string, percent: number, base: string | null, date: string | null) =>
    `Retenue de garantie totale : ${amount} (${percent} %${base ? ` de ${base}` : ""}), libérable ${date ? `le ${date}` : "un an après la réception des travaux"} sauf réserve non levée.`,
  retentionCaution: "Retenue de garantie remplacée par une caution bancaire.",
  balanceNote: "Facture de solde : les acomptes versés sont déduits du total des travaux.",
  paid: (date: string) =>
    `Payée le ${date}, par paiement en ligne (Stripe), directement à l'entreprise.`,
  paidRecorded: {
    virement: (date: string) => `Payée le ${date}, par virement, directement à l'entreprise.`,
    cheque: (date: string) => `Payée le ${date}, par chèque, directement à l'entreprise.`,
    especes: (date: string) => `Payée le ${date}, en espèces, directement à l'entreprise.`,
    carte_hors_menao: (date: string) => `Payée le ${date}, par carte, directement à l'entreprise.`,
  } as Record<string, (date: string) => string>,
  // Lot 113 (ADR 0491). TODO(legal) : coordonnées bancaires sur la facture, à faire valider.
  transfer: (iban: string, numero: string) =>
    `Règlement par virement : IBAN\u00a0${iban}, référence ${numero}.`,
  nature: "Nature de l'opération : prestation de services.",
  // Lot 118 (ADR 0502). TODO(legal) : fournitures vendues sans pose, à faire valider.
  natureGoods: "Nature de l'opération : livraison de biens.",
  depositNote: "Le montant de cet acompte sera déduit de la facture de solde.",
  // Lot 111 C2a. TODO(legal) : mentions de la facture à régler et de l'avoir, à faire valider par
  // l'expert-comptable (pénalités, indemnité forfaitaire due par les seuls professionnels).
  creditLine: (numero: string, date: string, reason: string) =>
    `Avoir sur la facture n° ${numero} du ${date} : ${reason}`,
  creditNote:
    "Cet avoir annule tout ou partie de la facture citée : le montant est déduit de ce qui reste dû, ou remboursé.",
  due: (date: string) => `À régler au plus tard le ${date}.`,
  latePayment:
    "En cas de retard de paiement : pénalités au taux de trois fois le taux d'intérêt légal ; pour un client professionnel, indemnité forfaitaire pour frais de recouvrement de 40 €. Pas d'escompte pour paiement anticipé.",
  footer: (name: string, siret: string | null) =>
    `${name}${siret ? ` · SIRET ${siret}` : ""} · Facture établie avec MENAO`,
};
const T = INVOICE_TEXTS;

/** Contenu de la facture (textes et montants mis en forme), indépendant du dessin. */
export function invoiceDocumentModel(d: InvoicePdfData): InvoiceDocumentModel {
  const exempt = d.issuer.vatExempt;
  const balance = d.kind === "solde" && d.lines && d.quoteTotals;
  const free = d.kind === "libre" && d.lines;
  return {
    title:
      d.kind === "situation" && d.situation
        ? T.situationTitle(d.situation.number)
        : T.title[d.kind],
    numberLine: T.number(d.numero),
    dateLine: T.date(dateLong(d.issuedOn)),
    quoteLine: d.amendment
      ? T.amendmentQuote(d.amendment.number, d.quote.numero)
      : d.quote.numero
        ? T.quote(d.quote.numero)
        : null,
    issuerName: winAnsi(d.issuer.name),
    issuerLines: issuerLines(d.issuer),
    issuerParts: issuerParts(d.issuer),
    vatExempt: exempt,
    clientLines: [d.client.name, ...d.client.addressLines].filter(Boolean).map(winAnsi),
    siteLines: d.site.addressLines.map(winAnsi),
    subjectLine: winAnsi(QUOTE_TEXTS.subject(d.site.title)),
    insuranceLine: insuranceLine(d.issuer),
    rows:
      d.kind === "avoir" && d.credited
        ? [
            {
              designation: winAnsi(
                T.creditLine(d.credited.numero, dateLong(d.credited.issuedOn), d.reason ?? ""),
              ),
              total: money(d.totals.totalHtCents),
            },
          ]
        : d.kind === "situation" && d.situation
          ? situationRows(d.situation, d.totals.totalHtCents)
          : balance || free
            ? [
                ...(d.lines ?? []).map((l) => ({
                  designation: winAnsi(`${l.designation} (${l.detail})`),
                  total: money(l.totalHtCents),
                })),
                ...(balance ? amendmentRows(d) : []),
              ]
            : d.kind === "acompte_avenant" && d.amendment
              ? [
                  {
                    designation: winAnsi(
                      T.amendmentDepositLine(
                        d.amendment.depositPercent,
                        d.amendment.number,
                        d.amendment.signedOn ? dateLong(d.amendment.signedOn) : null,
                        d.quote.numero,
                        money(d.amendment.totalTtcCents),
                      ),
                    ),
                    total: money(d.totals.totalHtCents),
                  },
                ]
              : [
                  {
                    designation: winAnsi(
                      (d.kind === "demarrage" ? T.startLine : T.depositLine)(
                        d.quote.tranchePercent ??
                          (d.kind === "acompte" ? d.quote.depositPercent : null),
                        d.quote.numero,
                        money(d.quote.totalTtcCents),
                      ),
                    ),
                    total: money(d.totals.totalHtCents),
                  },
                ],
    table: balance || free ? tableRows(d, exempt) : null,
    totals: [
      ...(balance
        ? balanceTotals(d, exempt)
        : exempt
          ? ([
              [T.totalHt, money(d.totals.totalHtCents)],
              [T.totalNet, money(d.totals.totalTtcCents)],
            ] as [string, string][])
          : [
              [T.totalHt, money(d.totals.totalHtCents)] as [string, string],
              ...d.vat.map(
                (v) => [T.vatLine(vatRate(v.rateBp)), money(v.tvaCents)] as [string, string],
              ),
              [T.totalTtc, money(d.totals.totalTtcCents)] as [string, string],
            ]),
      ...retentionTotals(d),
    ],
    paymentLine: d.paidOn
      ? winAnsi((T.paidRecorded[d.paymentMethod ?? ""] ?? T.paid)(dateLong(d.paidOn)))
      : d.dueOn
        ? winAnsi(T.due(dateLong(d.dueOn)))
        : null,
    transferLine:
      !d.paidOn && d.iban && d.kind !== "avoir"
        ? // Groupes de quatre liés par des insécables : l'IBAN n'est jamais coupé (F-377).
          winAnsi(T.transfer(d.iban.replace(/(.{4})(?=.)/g, "$1\u00a0"), d.numero))
        : null,
    mentions: [
      d.operationCategory === "biens" ? T.natureGoods : T.nature,
      ...(d.issuer.vatOnDebits && !exempt ? [QUOTE_TEXTS.vatOnDebits] : []),
      ...(d.kind === "solde"
        ? [T.balanceNote]
        : d.kind === "avoir"
          ? [
              T.creditNote,
              ...(d.amendment?.overpayment
                ? [
                    d.amendment.refund === false
                      ? T.overpaymentDeductedNote(
                          d.amendment.number,
                          d.amendment.signedOn ? dateLong(d.amendment.signedOn) : null,
                          d.credited?.numero ?? null,
                        )
                      : T.overpaymentNote(
                          d.amendment.number,
                          d.amendment.signedOn ? dateLong(d.amendment.signedOn) : null,
                        ),
                  ]
                : []),
            ]
          : d.kind === "libre"
            ? d.paidOn
              ? []
              : [T.latePayment]
            : d.kind === "situation"
              ? [
                  ...(d.situation
                    ? [
                        T.situationWork(
                          money(d.situation.workHtCents),
                          d.situation.workPercent,
                          Boolean(d.situation.amendments?.length),
                        ),
                      ]
                    : []),
                  ...(d.situation?.lines?.length ? [T.situationDetailed] : []),
                  T.situationNote,
                  ...(d.paidOn ? [] : [T.latePayment]),
                ]
              : [T.depositNote]),
      ...retentionMentions(d),
      ...(exempt ? [QUOTE_TEXTS.vatExempt] : []),
    ].map(winAnsi),
    footer: winAnsi(T.footer(d.issuer.name, d.issuer.siret)),
  };
}

/** Retenue de garantie de la facture (lot 114) : déduite après le total, puis le net à payer. */
function retentionTotals(d: InvoicePdfData): [string, string][] {
  const r = d.retention;
  if (r?.mode !== "retenue" || r.cents <= 0) return [];
  return [
    [
      winAnsi(
        r.final && r.cumulativeCents > r.cents ? T.retentionComplement : T.retention(r.percent),
      ),
      winAnsi(T.deducted(money(r.cents))),
    ],
    [T.netToPay, money(Math.max(0, d.totals.totalTtcCents - r.cents))],
  ];
}

/** Mention de la retenue : cumulée (situation), totale et date de libération (solde), caution. */
function retentionMentions(d: InvoicePdfData): string[] {
  const r = d.retention;
  if (!r) return [];
  if (r.mode === "caution") return [T.retentionCaution];
  if (r.cumulativeCents <= 0) return [];
  return [
    r.final
      ? T.retentionTotal(
          money(r.cumulativeCents),
          r.percent,
          r.baseCents ? money(r.baseCents) : null,
          r.releaseOn ? dateLong(r.releaseOn) : null,
        )
      : T.retentionCumulative(money(r.cumulativeCents)),
  ];
}

/** Montant signé : « + X » ou « – X » (pas de signe moins en WinAnsi). */
const signed = (cents: number) =>
  cents < 0 ? winAnsi(T.deducted(money(-cents))) : winAnsi(`+ ${money(cents)}`);

/** Lignes en colonnes : celles du devis en parties, puis celles des avenants (HT signé). */
function tableRows(d: InvoicePdfData, exempt: boolean): DocumentRow[] {
  const row = (l: InvoiceLine, total: string): DocumentRow => ({
    designation: winAnsi(l.designation),
    description: l.description?.trim() ? winAnsiLines(l.description.trim()) : null,
    quantity: l.cells?.quantity ?? "",
    unit: l.cells?.unit ?? "",
    unitPrice: l.cells?.unitPrice ?? "",
    vat: exempt ? "" : (l.cells?.vat ?? ""),
    total,
  });
  return [
    ...rowsBySection(d.lines ?? [], {
      title: (l) => l.section,
      cents: (l) => l.totalHtCents,
      row: (l) => row(l, money(l.totalHtCents)),
    }),
    ...(d.kind === "solde" ? (d.amendments ?? []) : []).flatMap((a) =>
      a.lines.map((l) => row(l, signed(l.totalHtCents))),
    ),
  ];
}

/** Lignes des avenants signés, après celles du devis (HT signé). */
function amendmentRows(d: InvoicePdfData): { designation: string; total: string }[] {
  return (d.amendments ?? []).flatMap((a) =>
    a.lines.map((l) => ({
      designation: winAnsi(l.detail ? `${l.designation} (${l.detail})` : l.designation),
      total: signed(l.totalHtCents),
    })),
  );
}

/** Totaux de la facture de solde : travaux, acomptes déduits, puis solde (dernière ligne). */
function balanceTotals(d: InvoicePdfData, exempt: boolean): [string, string][] {
  const works = d.quoteTotals;
  if (!works) return [];
  const deposits = (d.deposits ?? []).map(
    (dep) =>
      [
        winAnsi(
          dep.kind === "avoir" && dep.totalTtcCents < 0
            ? T.overpaymentAdded(dep.numero, dep.amendmentNumber ?? null)
            : dep.kind === "acompte_avenant"
              ? T.amendmentDepositDeducted(dep.numero, dep.amendmentNumber ?? null)
              : (dep.kind === "avoir"
                  ? T.creditDeducted
                  : dep.kind === "situation"
                    ? T.situationDeducted
                    : dep.kind === "demarrage"
                      ? T.startDeducted
                      : T.depositDeducted)(dep.numero),
        ),
        // Avoir de trop-perçu (montant négatif) : rajouté, l'argent est rendu au client à part.
        dep.totalTtcCents < 0
          ? signed(-dep.totalTtcCents)
          : winAnsi(T.deducted(money(dep.totalTtcCents))),
      ] as [string, string],
  );
  if (d.amendments?.length) {
    // Devis signé, chaque avenant, total des travaux, puis les déductions et le solde.
    const contract: [string, string][] = [
      [
        winAnsi(T.signedQuote(d.quote.numero, d.quoteSignedOn ? dateLong(d.quoteSignedOn) : null)),
        money(works.totalTtcCents),
      ],
      ...d.amendments.map(
        (a) =>
          [
            winAnsi(T.amendment(a.number, a.signedOn ? dateLong(a.signedOn) : null)),
            signed(a.totalTtcCents),
          ] as [string, string],
      ),
      [
        exempt ? T.worksNet : T.contractTtc,
        money(
          d.contractTotalTtcCents ??
            works.totalTtcCents + d.amendments.reduce((sum, a) => sum + a.totalTtcCents, 0),
        ),
      ],
    ];
    return exempt
      ? [...contract, ...deposits, [T.balanceNet, money(d.totals.totalTtcCents)]]
      : [
          ...contract,
          ...deposits,
          [T.balanceHt, money(d.totals.totalHtCents)],
          ...d.vat.map(
            (v) =>
              [winAnsi(T.balanceVat(vatRate(v.rateBp))), money(v.tvaCents)] as [string, string],
          ),
          [T.balanceTtc, money(d.totals.totalTtcCents)],
        ];
  }
  if (exempt) {
    return [
      [T.worksNet, money(works.totalTtcCents)],
      ...deposits,
      [T.balanceNet, money(d.totals.totalTtcCents)],
    ];
  }
  return [
    [T.worksHt, money(works.totalHtCents)],
    ...works.vat.map(
      (v) => [winAnsi(T.vatLine(vatRate(v.rateBp))), money(v.tvaCents)] as [string, string],
    ),
    [T.worksTtc, money(works.totalTtcCents)],
    ...deposits,
    [T.balanceHt, money(d.totals.totalHtCents)],
    ...d.vat.map(
      (v) => [winAnsi(T.balanceVat(vatRate(v.rateBp))), money(v.tvaCents)] as [string, string],
    ),
    [T.balanceTtc, money(d.totals.totalTtcCents)],
  ];
}

/**
 * Lignes d'une situation : travaux de la période par partie (HT avant remise), puis l'écart avec
 * le montant facturé (remise du devis et acomptes repris), pour que les lignes tombent juste.
 */
function situationRows(
  s: NonNullable<InvoicePdfData["situation"]>,
  totalHtCents: number,
): { designation: string; total: string }[] {
  const rows = s.rows
    .filter((r) => r.percent > r.previousPercent)
    .map((r) => ({
      designation: winAnsi(T.situationRow(r.title, r.previousPercent, r.percent)),
      total: money(r.periodHtCents),
    }));
  // Avenants signés (lot 112 F2) : avancement de leur partie, puis moins-values déduites en entier.
  for (const a of s.amendments ?? []) {
    const date = a.signedOn ? dateLong(a.signedOn) : null;
    if (a.percent > a.previousPercent) {
      rows.push({
        designation: winAnsi(
          T.situationAmendmentRow(
            a.number,
            date,
            a.previousPercent,
            a.percent,
            money(a.workHtCents),
            money(a.htCents),
          ),
        ),
        total: money(a.periodHtCents),
      });
    }
    if (a.moinsPeriodHtCents > 0) {
      rows.push({
        designation: winAnsi(T.situationAmendmentMoins(a.number, date)),
        total: winAnsi(T.deducted(money(a.moinsPeriodHtCents))),
      });
    }
  }
  const period =
    s.rows.reduce((sum, r) => sum + (r.percent > r.previousPercent ? r.periodHtCents : 0), 0) +
    (s.amendments ?? []).reduce(
      (sum, a) =>
        sum + (a.percent > a.previousPercent ? a.periodHtCents : 0) - a.moinsPeriodHtCents,
      0,
    );
  const adjustment = totalHtCents - period;
  return adjustment === 0
    ? rows
    : [
        ...rows,
        {
          designation: winAnsi(T.situationAdjustment),
          total: adjustment < 0 ? winAnsi(T.deducted(money(-adjustment))) : money(adjustment),
        },
      ];
}
