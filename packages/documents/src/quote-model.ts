/**
 * Contenu du devis (F-20), commun au PDF et à l'aperçu web : textes et montants mis en forme,
 * testés à part du dessin. Mentions minimales de la spec, à faire valider par l'expert-comptable :
 * TODO(legal) numérotation, durée de validité, mentions de TVA (taux réduits, franchise en base),
 * assurance décennale, « Devis reçu avant l'exécution des travaux », « Bon pour accord ».
 * TODO(legal) non collectés à ce jour : RCS ou RM et capital social des sociétés, médiateur de la
 * consommation, information sur le droit de rétractation.
 */
import type { DocumentStyle } from "../../core/src/document-style.ts";
import type { QuoteLineType, QuoteUnit } from "../../core/src/quote.ts";
import {
  dateLong,
  money,
  percentBp,
  phoneNumber,
  quantity,
  unit,
  vatRate,
  winAnsi,
  winAnsiLines,
} from "./format.ts";

export type QuotePdfData = {
  /** Modèle et couleur (lot 116, ADR 0499) ; absent : Classique bleu. */
  style?: DocumentStyle;
  /** Brouillon : filigrane « APERÇU », numéro et modalités fixés à l'envoi. */
  preview: boolean;
  /** Client de l'artisan (carnet, lot 111) : règlement direct, pas forcément en ligne. */
  ownClient?: boolean;
  numero: string | null;
  /** Date d'émission (AAAA-MM-JJ). */
  issuedOn: string;
  validUntil: string | null;
  validityDays: number;
  issuer: {
    name: string;
    tradeName: string | null;
    addressLines: string[];
    siret: string | null;
    legalForm: string | null;
    vatNumber: string | null;
    vatExempt: boolean;
    /** Immatriculation (RM ou RCS) et capital social (lot 118, ADR 0502). */
    registration?: string;
    capitalCents?: number;
    /** Option pour le paiement de la TVA d'après les débits (lot 118). */
    vatOnDebits?: boolean;
    email: string | null;
    phone: string | null;
    insurance: { insurer: string | null; policy: string | null; coverage: string | null } | null;
    /** Activité non soumise à l'assurance décennale obligatoire (déclarée par l'artisan). */
    insuranceExempt?: boolean;
  };
  client: { name: string; addressLines: string[] };
  site: { title: string; addressLines: string[] };
  startDate: string | null;
  duration: string | null;
  /** Note en bas du devis (F-236), réglée par l'entreprise. */
  note?: string | null;
  /** Note propre à ce devis (lot 111), avant celle de l'entreprise. */
  quoteNote?: string | null;
  /** Remise du devis (lot 111), en centimes HT ; pourcentage si elle a été saisie ainsi. */
  discount?: { amountCents: number; percentBp: number | null } | null;
  schedule: {
    percent: number;
    trigger: "signature" | "demarrage" | "reception";
    amountCents: number;
  }[];
  /**
   * Retenue de garantie (lot 114, ADR 0492), seulement quand l'option est prise : taux et montant
   * prévu sur le devis, ou caution bancaire (simple mention).
   */
  retention?:
    { mode: "retenue"; percent: number; amountCents: number } | { mode: "caution" } | null;
  lines: {
    type: QuoteLineType;
    designation: string;
    description: string | null;
    quantityMilli: number;
    unit: QuoteUnit;
    unitPriceHtCents: number;
    vatRateBp: number;
    totalHtCents: number;
    /** Lot 111 : partie, ligne en option, unité libre (absents des anciens devis). */
    section?: string | null;
    isOption?: boolean;
    unitLabel?: string | null;
  }[];
  totals: {
    totalHtCents: number;
    totalTvaCents: number;
    totalTtcCents: number;
    vat: { rateBp: number; baseHtCents: number; tvaCents: number }[];
  };
};

export type QuoteDocumentModel = {
  title: string;
  numberLine: string;
  dateLine: string;
  validityLine: string;
  issuerName: string;
  /** Franchise en base de TVA : pas de taux par ligne. */
  vatExempt: boolean;
  issuerLines: string[];
  issuerParts: IssuerParts;
  clientLines: string[];
  siteLines: string[];
  subjectLine: string;
  insuranceLine: string;
  datesLine: string;
  rows: {
    designation: string;
    description: string | null;
    quantity: string;
    unit: string;
    unitPrice: string;
    vat: string;
    total: string;
    /**
     * Lot 111 : titre de partie, sous-total de partie ou ligne en option ; absent pour une ligne
     * ordinaire (les devis sans partie ni option gardent exactement les mêmes lignes).
     */
    kind?: "section" | "subtotal" | "option";
  }[];
  totals: [label: string, value: string][];
  scheduleLines: string[];
  /** Échéancier pas encore choisi (aperçu d'un brouillon). */
  scheduleNote: string | null;
  /** Note de l'entreprise (F-236), après l'échéancier. */
  note: string | null;
  /** Note propre au devis (lot 111), avant celle de l'entreprise. */
  quoteNote: string | null;
  mentions: string[];
  footer: string;
  /**
   * Devis envoyé (ADR 0157) : « Confidentiel – établi pour [client], usage personnel », en pied de
   * page et en filigrane sur chaque page. Null pour l'aperçu d'un brouillon.
   */
  confidential: string | null;
};

export const QUOTE_TEXTS = {
  title: "DEVIS",
  number: (n: string) => `N° ${n}`,
  numberPreview: "Aperçu : numéro attribué à l'envoi",
  date: (d: string) => `Date : ${d}`,
  validUntil: (d: string) => `Valable jusqu'au ${d}`,
  validityPreview: (days: number) => `Validité : ${days} jours à compter de l'envoi`,
  siret: (s: string) => `SIRET : ${s}`,
  vatNumber: (v: string) => `TVA intracommunautaire : ${v}`,
  vatExempt: "TVA non applicable, art. 293 B du CGI",
  // Lot 118 (ADR 0502). TODO(legal) : formulation des mentions, à faire valider.
  capital: (amount: string) => `Capital social : ${amount}`,
  vatOnDebits: "Option pour le paiement de la taxe d'après les débits",
  client: "Client",
  site: "Adresse du chantier",
  subject: (t: string) => `Objet : ${t}`,
  insurance: (i: string, p: string, c: string) =>
    `Assurance décennale : ${i}, contrat n° ${p}, couverture géographique : ${c}`,
  insuranceMissing: "Assurance décennale : informations à compléter",
  dates: (start: string, duration: string) =>
    `Début prévisionnel des travaux : ${start}. Durée estimée : ${duration}.`,
  datesPreview: "Début prévisionnel et durée des travaux : précisés à l'envoi du devis.",
  columns: {
    designation: "Désignation",
    quantity: "Qté",
    unit: "Unité",
    unitPrice: "PU HT",
    vat: "TVA",
    total: "Total HT",
  },
  totalHt: "Total HT",
  totalLines: "Total des lignes HT",
  discount: (percent: string | null) => (percent ? `Remise (${percent} %)` : "Remise"),
  subtotal: (title: string) => `Sous-total ${title}`,
  option: (designation: string) => `Option : ${designation}`,
  optionTotal: (amount: string) => `(${amount})`,
  optionsMention: "Les lignes en option ne sont pas comprises dans le total.",
  vatLine: (rate: string) => `TVA ${rate}`,
  totalTtc: "Total TTC",
  totalNet: "Total net à payer",
  scheduleTitle: "Échéancier de paiement",
  schedulePending: "Précisé à l'envoi du devis.",
  tranche: (percent: number, trigger: "signature" | "demarrage" | "reception", amount: string) =>
    trigger === "signature"
      ? `${percent} % à la signature du devis, soit ${amount}`
      : trigger === "demarrage"
        ? `${percent} % au démarrage des travaux, soit ${amount}`
        : `${percent} % à la réception des travaux, soit ${amount}`,
  // Lot 114 (ADR 0492). TODO(legal) : mention de la retenue de garantie au devis (loi du 16 juillet
  // 1971, plafond de 5 %, caution de substitution), à faire valider.
  trancheNetOfRetention: (line: string) => `${line}, retenue de garantie déduite`,
  retentionTranche: (percent: number, amount: string) =>
    `Retenue de garantie de ${percent} %, un an après la réception des travaux, soit ${amount}`,
  retentionCaution: "Retenue de garantie remplacée par une caution bancaire.",
  payment:
    "Règlement en ligne via MENAO, par paiement sécurisé Stripe versé directement à l'entreprise, selon l'échéancier ci-dessus.",
  paymentDirect: "Règlement directement à l'entreprise, selon l'échéancier ci-dessus.",
  received: "Devis reçu avant l'exécution des travaux.",
  reducedVat:
    "Taux réduit de TVA : travaux dans un logement achevé depuis plus de deux ans ; le client atteste remplir les conditions d'application.",
  note: (text: string) => `Note : ${text}`,
  agreement: "Bon pour accord",
  agreementDate: "Date :",
  agreementSignature: "Signature du client :",
  footer: (name: string, siret: string | null) =>
    `${name}${siret ? ` · SIRET ${siret}` : ""} · Devis établi avec MENAO`,
  page: (n: number, total: number) => `Page ${n} / ${total}`,
  watermark: "APERÇU",
  confidential: (client: string) => `Confidentiel – établi pour ${client}, usage personnel`,
};
const T = QUOTE_TEXTS;

export type Issuer = QuotePdfData["issuer"];

/** Identité de l'artisan en groupes (F-377) : enseigne, adresse, mentions de l'entreprise, contact. */
export type IssuerParts = {
  tradeName: string | null;
  address: string[];
  legal: string[];
  contact: string;
};

export function issuerParts(issuer: Issuer): IssuerParts {
  const clean = (lines: (string | null | undefined)[]) =>
    lines.filter((line): line is string => Boolean(line)).map(winAnsi);
  return {
    tradeName:
      // « HADDAD PLOMBERIE » puis « Haddad Plomberie » : le même nom ne s'écrit pas deux fois.
      issuer.tradeName && issuer.tradeName.toLowerCase() !== issuer.name.toLowerCase()
        ? winAnsi(issuer.tradeName)
        : null,
    address: clean(issuer.addressLines),
    legal: clean([
      issuer.legalForm,
      issuer.siret && T.siret(issuer.siret),
      issuer.registration,
      issuer.capitalCents ? T.capital(money(issuer.capitalCents)) : null,
      issuer.vatExempt ? T.vatExempt : issuer.vatNumber ? T.vatNumber(issuer.vatNumber) : null,
    ]),
    contact: winAnsi(
      [issuer.email, issuer.phone && phoneNumber(issuer.phone)].filter(Boolean).join(" · "),
    ),
  };
}

/** Les mêmes lignes à la suite : en-tête des documents à l'écran. */
export function issuerLines(issuer: Issuer): string[] {
  const { tradeName, address, legal, contact } = issuerParts(issuer);
  return [tradeName, ...address, ...legal, contact].filter((line): line is string => Boolean(line));
}

/** Assurance décennale (obligatoire sur les devis et les factures du bâtiment). */
/**
 * Ligne de l'assurance décennale ; vide pour une activité non soumise (audit du 31/10/2026).
 * TODO(legal) : confirmer qu'aucune autre mention n'est due dans ce cas (RC Pro).
 */
export function insuranceLine(issuer: Issuer): string {
  if (issuer.insuranceExempt && !issuer.insurance) return "";
  const ins = issuer.insurance;
  return winAnsi(
    ins?.insurer && ins.policy && ins.coverage
      ? T.insurance(ins.insurer, ins.policy, ins.coverage)
      : T.insuranceMissing,
  );
}

/** Contenu du devis (textes et montants mis en forme), indépendant du dessin. */
export function quoteDocumentModel(d: QuotePdfData): QuoteDocumentModel {
  // Un devis qui compte de la TVA ne porte jamais la mention de franchise, même si l'artisan a
  // changé de régime depuis l'envoi (check-up particulier, ADR 0454).
  const issuer = { ...d.issuer, vatExempt: d.issuer.vatExempt && d.totals.totalTvaCents === 0 };
  const reduced = d.lines.some((l) => l.vatRateBp === 550 || l.vatRateBp === 1000);
  return {
    title: T.title,
    numberLine: d.preview || !d.numero ? T.numberPreview : T.number(d.numero),
    dateLine: T.date(dateLong(d.issuedOn)),
    validityLine:
      d.preview || !d.validUntil
        ? T.validityPreview(d.validityDays)
        : T.validUntil(dateLong(d.validUntil)),
    issuerName: winAnsi(issuer.name),
    vatExempt: issuer.vatExempt,
    issuerLines: issuerLines(issuer),
    issuerParts: issuerParts(issuer),
    clientLines: [d.client.name, ...d.client.addressLines].filter(Boolean).map(winAnsi),
    siteLines: d.site.addressLines.map(winAnsi),
    subjectLine: winAnsi(T.subject(d.site.title)),
    insuranceLine: insuranceLine(issuer),
    datesLine: winAnsi(
      !d.preview && d.startDate && d.duration
        ? T.dates(dateLong(d.startDate), d.duration)
        : T.datesPreview,
    ),
    rows: quoteRows(d, issuer.vatExempt),
    totals: issuer.vatExempt
      ? [
          ...discountTotals(d),
          [T.totalHt, money(d.totals.totalHtCents)],
          [T.totalNet, money(d.totals.totalTtcCents)],
        ]
      : [
          ...discountTotals(d),
          [T.totalHt, money(d.totals.totalHtCents)],
          ...d.totals.vat.map(
            (v) => [T.vatLine(vatRate(v.rateBp)), money(v.tvaCents)] as [string, string],
          ),
          [T.totalTtc, money(d.totals.totalTtcCents)],
        ],
    scheduleLines: scheduleLines(d),
    scheduleNote: d.schedule.length ? null : winAnsi(T.schedulePending),
    // Sur une ligne : les retours à la ligne de la note deviennent des espaces (PDF en WinAnsi).
    note: d.note?.trim() ? winAnsi(T.note(d.note.replace(/\s+/g, " ").trim())) : null,
    quoteNote: d.quoteNote?.trim() ? winAnsi(d.quoteNote.replace(/\s+/g, " ").trim()) : null,
    mentions: [
      ...(d.lines.some((l) => l.isOption) ? [T.optionsMention] : []),
      d.ownClient ? T.paymentDirect : T.payment,
      T.received,
      ...(d.retention?.mode === "caution" ? [T.retentionCaution] : []),
      ...(issuer.vatExempt ? [T.vatExempt] : reduced ? [T.reducedVat] : []),
    ].map(winAnsi),
    footer: winAnsi(T.footer(issuer.name, issuer.siret)),
    confidential: d.preview ? null : winAnsi(T.confidential(d.client.name)),
  };
}

/**
 * Échéancier (F-21) ; avec une retenue de garantie (lot 114), la dernière tranche (réception) est
 * nette de la retenue, puis une ligne pour la retenue, payée un an après la réception.
 */
function scheduleLines(d: QuotePdfData): string[] {
  const retention =
    d.retention?.mode === "retenue" && d.retention.amountCents > 0 ? d.retention : null;
  const lines = d.schedule.map((s) => T.tranche(s.percent, s.trigger, money(s.amountCents)));
  if (retention) {
    const reception = d.schedule.findIndex((s) => s.trigger === "reception");
    const at = reception >= 0 ? reception : d.schedule.length - 1;
    const tranche = d.schedule[at];
    if (tranche) {
      lines[at] = T.trancheNetOfRetention(
        T.tranche(
          tranche.percent,
          tranche.trigger,
          money(Math.max(0, tranche.amountCents - retention.amountCents)),
        ),
      );
    }
    lines.push(T.retentionTranche(retention.percent, money(retention.amountCents)));
  }
  return lines.map(winAnsi);
}

type Line = QuotePdfData["lines"][number];
/** Ligne du tableau d'un document (devis, facture), textes mis en forme. */
export type DocumentRow = QuoteDocumentModel["rows"][number];
type Row = DocumentRow;

function lineRow(l: Line, vatExempt: boolean): Row {
  const row: Row = {
    designation: winAnsi(l.isOption ? T.option(l.designation) : l.designation),
    description: l.description?.trim() ? winAnsiLines(l.description.trim()) : null,
    quantity: quantity(l.quantityMilli),
    unit: l.unitLabel ? winAnsi(l.unitLabel) : unit(l.unit),
    unitPrice: money(l.unitPriceHtCents),
    vat: vatExempt ? "-" : vatRate(l.vatRateBp),
    total: l.isOption ? T.optionTotal(money(l.totalHtCents)) : money(l.totalHtCents),
  };
  if (l.isOption) row.kind = "option";
  return row;
}

function quoteRows(d: QuotePdfData, vatExempt: boolean): Row[] {
  return rowsBySection(d.lines, {
    title: (l) => l.section,
    cents: (l) => (l.isOption ? 0 : l.totalHtCents),
    row: (l) => lineRow(l, vatExempt),
  });
}

/**
 * Lignes du tableau (lot 111) : un document sans partie garde ses lignes telles quelles ; sinon,
 * chaque partie a son titre puis son sous-total HT (options exclues).
 */
export function rowsBySection<L>(
  lines: readonly L[],
  read: {
    title: (line: L) => string | null | undefined;
    cents: (line: L) => number;
    row: (line: L) => DocumentRow;
  },
): DocumentRow[] {
  const title = (l: L) => read.title(l)?.trim() || null;
  if (!lines.some(title)) return lines.map(read.row);
  const rows: Row[] = [];
  const empty = { description: null, quantity: "", unit: "", unitPrice: "", vat: "" };
  let current: { title: string | null; subtotal: number } | null = null;
  const close = () => {
    if (current?.title) {
      rows.push({
        kind: "subtotal",
        designation: winAnsi(T.subtotal(current.title)),
        total: money(current.subtotal),
        ...empty,
      });
    }
  };
  for (const l of lines) {
    if (!current || current.title !== title(l)) {
      close();
      current = { title: title(l), subtotal: 0 };
      if (current.title) {
        rows.push({ kind: "section", designation: winAnsi(current.title), total: "", ...empty });
      }
    }
    rows.push(read.row(l));
    current.subtotal += read.cents(l);
  }
  close();
  return rows;
}

/** « Total des lignes HT » puis « Remise », seulement quand le devis a une remise. */
function discountTotals(d: QuotePdfData): [string, string][] {
  const amount = d.discount?.amountCents ?? 0;
  if (amount <= 0) return [];
  const percent = d.discount?.percentBp ? percentBp(d.discount.percentBp) : null;
  return [
    [T.totalLines, money(d.totals.totalHtCents + amount)],
    // Même signe que sur une facture ou un avenant (« – 152,00 € », F-377).
    [T.discount(percent), winAnsi(`\u2013\u00a0${money(amount)}`)],
  ];
}
