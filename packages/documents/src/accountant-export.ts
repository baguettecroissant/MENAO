/**
 * Archive envoyée au comptable (F-63, ADR 0187) : factures et dépenses d'une période, en tableaux
 * CSV (mêmes formats que les exports du site et de l'application) et en pièces (PDF des factures,
 * factures et tickets des dépenses), dans un fichier ZIP. Commun à l'Edge Function
 * accountant-export (Deno) et aux tests ; les imports portent leur extension.
 */
import { zipSync, type Zippable } from "fflate";
import { expensesCsv } from "./expenses-csv.ts";
import {
  invoiceAmendmentLabel,
  invoiceCsvParties,
  invoiceRetentionCents,
  invoicesCsv,
  isCreditNote,
} from "./invoices-csv.ts";

/** Textes de l'archive (en-têtes repris des exports du site). */
export const ACCOUNTANT_EXPORT_TEXTS = {
  invoiceHeaders: [
    "Numéro",
    "Date",
    "Type",
    "Client",
    "Chantier",
    "Devis",
    "Total HT",
    "TVA",
    "Total TTC",
    "Encaissée le",
    "Mode d'encaissement",
    // Lot 112 F2 : avenants de la facture (dernière colonne, les autres gardent leur place).
    "Avenant",
    // Lot 114 : retenue de garantie de la facture, après.
    "Retenue de garantie",
  ],
  paymentMode: "Paiement en ligne (Stripe)",
  invoiceKinds: {
    acompte: "Acompte",
    demarrage: "Acompte au démarrage",
    solde: "Solde",
    libre: "Facture libre",
    situation: "Facture de situation",
    avoir: "Avoir",
    acompte_avenant: "Acompte d'avenant",
  } as Record<string, string>,
  /** `avenants.csv` (lot 112 F2) : avenants signés dans la période. */
  amendmentHeaders: ["Signé le", "Avenant", "Devis", "HT", "TVA", "TTC", "Paiement"],
  amendmentNumber: (n: number) => `n° ${n}`,
  amendmentPayment: {
    solde: "Ajouté au solde",
    acompte: (percent: number) => `Acompte ${percent} %`,
    credit: (numeros: readonly string[]) => `Avoir ${numeros.join(", ")}`,
  },
  expenseHeaders: [
    "Date",
    "Fournisseur",
    "Numéro",
    "Titre",
    "Type",
    "Catégorie",
    "Chantier",
    "Total HT",
    "TVA",
    "Total TTC",
    "Échéance",
    "Payée le",
  ],
  expenseKinds: { facture: "Facture", ticket: "Ticket" } as Record<string, string>,
  expenseCategories: {
    materiaux: "Matériaux",
    outillage: "Outillage",
    location: "Location",
    sous_traitance: "Sous-traitance",
    carburant: "Carburant et déplacements",
    abonnements: "Logiciel et abonnements",
    autre: "Autre",
  } as Record<string, string>,
  // Synthèse de la période (agent comptable avancé, ADR 0237) : totaux, sans commentaire.
  summaryHeaders: ["Pièces", "Nombre", "Total HT", "TVA", "Total TTC"],
  summaryRows: { invoices: "Factures émises", creditNotes: "Avoirs émis", expenses: "Dépenses" },
  /**
   * Note de l'archive (F-267) : fidèle à ce que contient le ZIP. Les dossiers ne sont annoncés que
   * s'ils existent, et les pièces absentes sont listées pour que le comptable les demande.
   */
  readme: (c: AccountantReadme) => {
    const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
    const lines = [
      `${c.company} — ${c.period}`,
      "",
      "Export préparé par MENAO pour le comptable de l'entreprise.",
      "",
    ];
    if (c.invoices) {
      const { count, pdfs, missing } = c.invoices;
      lines.push(
        count === 0
          ? "Factures émises : aucune sur la période (factures.csv vide)."
          : `Factures émises : ${count} (factures.csv, avec la date et le mode d'encaissement${
              pdfs > 0 ? `, et ${pdfs} PDF dans le dossier « factures »` : " ; aucun PDF joint"
            }).`,
      );
      if (missing.length > 0) {
        lines.push(
          `${plural(missing.length, "Facture sans PDF dans l'archive", "Factures sans PDF dans l'archive")} : ${missing.join(", ")} (à demander à l'entreprise).`,
        );
      }
      lines.push("");
    }
    if (c.amendments) {
      lines.push(
        `Avenants signés : ${c.amendments} (avenants.csv, avec leur montant et leur paiement).`,
        "",
      );
    }
    if (c.expenses) {
      const { count, pieces, missing } = c.expenses;
      lines.push(
        count === 0
          ? "Dépenses : aucune sur la période (depenses.csv vide)."
          : `Dépenses : ${count} (depenses.csv${
              pieces > 0
                ? `, et ${pieces} ${plural(pieces, "pièce", "pièces")} dans le dossier « depenses »`
                : " ; aucune pièce jointe"
            }).`,
      );
      if (missing.length > 0) {
        lines.push(
          `${plural(missing.length, "Pièce manquante", "Pièces manquantes")} (${missing.length}), à demander à l'entreprise :`,
          ...missing.map((m) => `- ${m}`),
        );
      }
      lines.push("");
    }
    if (c.summary)
      lines.push(
        "Synthèse de la période : synthese.csv (totaux des factures et des dépenses).",
        "",
      );
    lines.push("Tableaux CSV séparés par « ; », montants en euros avec une virgule décimale.", "");
    return lines.join("\r\n");
  },
  /** Ligne d'une pièce manquante : date, fournisseur ou titre, numéro, montant TTC. */
  missingPiece: (e: {
    issuedOn: string;
    label: string;
    reference: string | null;
    ttc: string;
    leftOut: boolean;
  }) =>
    [
      e.issuedOn,
      e.label,
      e.reference,
      `${e.ttc} € TTC`,
      e.leftOut
        ? "pièce déposée mais non jointe (trop volumineuse), à télécharger dans MENAO"
        : null,
    ]
      .filter(Boolean)
      .join(" · "),
};

/** Ce que contient vraiment l'archive, pour sa note (F-267). */
export type AccountantReadme = {
  company: string;
  period: string;
  invoices: { count: number; pdfs: number; missing: string[] } | null;
  /** Avenants signés dans la période (lot 112 F2) ; absent ou 0 : pas de fichier avenants.csv. */
  amendments?: number;
  expenses: { count: number; pieces: number; missing: string[] } | null;
  summary: boolean;
};

export type AccountantInvoice = {
  numero: string;
  /** AAAA-MM-JJ. */
  issuedOn: string;
  kind: string;
  /** Instantané de la facture (`invoices.document`) : client, chantier et devis. */
  document: unknown;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  /** PDF de la facture, ou null s'il n'a pas pu être produit. */
  pdf: Uint8Array | null;
};

/** Avenant signé dans la période (lot 112 F2), pour `avenants.csv`. */
export type AccountantAmendment = {
  /** AAAA-MM-JJ, heure de Paris. */
  signedOn: string;
  number: number;
  quoteNumero: string | null;
  /** Montants signés : négatifs pour une moins-value. */
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  paymentMode: "solde" | "acompte";
  depositPercent: number | null;
  /** Avoirs de trop-perçu émis à sa signature (numéros AV-…). */
  creditNotes: string[];
};

export type AccountantExpense = {
  issuedOn: string;
  supplier: string | null;
  reference: string | null;
  title: string;
  kind: string;
  category: string | null;
  chantier: string | null;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  dueOn: string | null;
  paidOn: string | null;
  /** Pièce de la dépense, avec son extension (« pdf », « jpg », « png »). */
  piece: { bytes: Uint8Array; extension: string } | null;
  /**
   * Pièce déposée par l'artisan mais restée hors de l'archive (taille ou lecture) : signalée à
   * part dans la note (F-267). Absente : la dépense n'a pas de pièce.
   */
  pieceLeftOut?: boolean;
};

/** Morceau de nom de fichier sans accents ni caractères spéciaux (« Négoce Exemple » → « negoce-exemple »). */
export function fileSlug(value: string, max = 40): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

/** Nom unique de la pièce d'une dépense : date, fournisseur (ou titre), numéro. */
export function expensePieceName(
  expense: Pick<AccountantExpense, "issuedOn" | "supplier" | "reference" | "title">,
  extension: string,
  used: Set<string>,
): string {
  const base = [
    expense.issuedOn,
    fileSlug(expense.supplier ?? expense.title),
    fileSlug(expense.reference ?? "", 30),
  ]
    .filter(Boolean)
    .join("_");
  let name = `${base}.${extension}`;
  for (let n = 2; used.has(name); n++) name = `${base}-${n}.${extension}`;
  used.add(name);
  return name;
}

/**
 * Fichier ZIP de l'export : `factures.csv` et `factures/<numéro>.pdf`, `depenses.csv` et
 * `depenses/<date>_<fournisseur>_<numéro>.<ext>`, et un `LISEZ-MOI.txt`. `invoices` ou
 * `expenses` à null : la partie n'est pas demandée par l'artisan. Les pièces, déjà compressées,
 * sont rangées sans recompression.
 */
export function accountantArchive({
  company,
  period,
  invoices,
  amendments = null,
  expenses,
  summary = false,
}: {
  company: string;
  period: string;
  invoices: AccountantInvoice[] | null;
  /**
   * Avenants signés dans la période (lot 112 F2), avec les factures : `avenants.csv`, seulement
   * s'il y en a (l'archive d'un artisan sans avenant ne change pas).
   */
  amendments?: AccountantAmendment[] | null;
  expenses: AccountantExpense[] | null;
  /** Ajoute `synthese.csv` (Premium et Entreprise, ADR 0237). */
  summary?: boolean;
}): Uint8Array {
  const t = ACCOUNTANT_EXPORT_TEXTS;
  const text = (value: string) => new TextEncoder().encode(value);
  const files: Zippable = {};
  const stored = (bytes: Uint8Array) => [bytes, { level: 0 }] as [Uint8Array, { level: 0 }];

  if (invoices) {
    files["factures.csv"] = text(
      invoicesCsv(
        t.invoiceHeaders,
        invoices.map((invoice) => ({
          numero: invoice.numero,
          issuedOn: invoice.issuedOn,
          kind: t.invoiceKinds[invoice.kind] ?? invoice.kind,
          ...invoiceCsvParties(invoice.document, t.paymentMode),
          totalHtCents: invoice.totalHtCents,
          totalTvaCents: invoice.totalTvaCents,
          totalTtcCents: invoice.totalTtcCents,
          credit: isCreditNote(invoice.kind),
          amendment: invoiceAmendmentLabel(invoice.document),
          retentionCents: invoiceRetentionCents(invoice.document),
        })),
        { amendmentColumn: true, retentionColumn: true },
      ),
    );
    for (const invoice of invoices) {
      if (invoice.pdf) files[`factures/${invoice.numero}.pdf`] = stored(invoice.pdf);
    }
  }
  const withAmendments = Boolean(invoices && amendments && amendments.length > 0);
  if (withAmendments && amendments) files["avenants.csv"] = text(amendmentsCsv(amendments));

  if (expenses) {
    files["depenses.csv"] = text(
      expensesCsv(
        t.expenseHeaders,
        expenses.map((expense) => ({
          issuedOn: expense.issuedOn,
          supplier: expense.supplier ?? "",
          reference: expense.reference ?? "",
          title: expense.title,
          kind: t.expenseKinds[expense.kind] ?? expense.kind,
          category: expense.category ? (t.expenseCategories[expense.category] ?? "") : "",
          chantier: expense.chantier ?? "",
          totalHtCents: expense.totalHtCents,
          totalTvaCents: expense.totalTvaCents,
          totalTtcCents: expense.totalTtcCents,
          dueOn: expense.dueOn ?? "",
          paidOn: expense.paidOn ?? "",
        })),
      ),
    );
    const used = new Set<string>();
    for (const expense of expenses) {
      if (!expense.piece) continue;
      files[`depenses/${expensePieceName(expense, expense.piece.extension, used)}`] = stored(
        expense.piece.bytes,
      );
    }
  }

  const withSummary = summary && Boolean(invoices || expenses);
  if (withSummary) {
    files["synthese.csv"] = text(accountantSummaryCsv(invoices, expenses));
  }
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  files["LISEZ-MOI.txt"] = text(
    t.readme({
      company,
      period,
      invoices: invoices && {
        count: invoices.length,
        pdfs: invoices.filter((i) => i.pdf).length,
        missing: invoices.filter((i) => !i.pdf).map((i) => i.numero),
      },
      ...(withAmendments && amendments ? { amendments: amendments.length } : {}),
      expenses: expenses && {
        count: expenses.length,
        pieces: expenses.filter((e) => e.piece).length,
        missing: expenses
          .filter((e) => !e.piece)
          .map((e) =>
            t.missingPiece({
              issuedOn: e.issuedOn,
              label: e.supplier ?? e.title,
              reference: e.reference,
              ttc: amount(e.totalTtcCents),
              leftOut: e.pieceLeftOut === true,
            }),
          ),
      },
      summary: withSummary,
    }),
  );
  return zipSync(files, { level: 6 });
}

/**
 * `synthese.csv` : nombre et totaux HT, TVA et TTC des factures et des dépenses de la période
 * (parties demandées seulement). Mêmes conventions que les autres tableaux.
 */
export function accountantSummaryCsv(
  invoices: readonly AccountantInvoice[] | null,
  expenses: readonly AccountantExpense[] | null,
): string {
  const t = ACCOUNTANT_EXPORT_TEXTS;
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  const row = (
    label: string,
    items: readonly { totalHtCents: number; totalTvaCents: number; totalTtcCents: number }[],
    sign = 1,
  ) => [
    label,
    String(items.length),
    amount(sign * items.reduce((sum, i) => sum + i.totalHtCents, 0)),
    amount(sign * items.reduce((sum, i) => sum + i.totalTvaCents, 0)),
    amount(sign * items.reduce((sum, i) => sum + i.totalTtcCents, 0)),
  ];
  // Avoirs (lot 111 C2a) : ligne à part, en négatif ; absente s'il n'y en a pas.
  const credits = invoices?.filter((i) => isCreditNote(i.kind)) ?? [];
  const lines = [
    [...t.summaryHeaders],
    ...(invoices
      ? [
          row(
            t.summaryRows.invoices,
            invoices.filter((i) => !isCreditNote(i.kind)),
          ),
        ]
      : []),
    ...(credits.length > 0 ? [row(t.summaryRows.creditNotes, credits, -1)] : []),
    ...(expenses ? [row(t.summaryRows.expenses, expenses)] : []),
  ];
  return `${String.fromCharCode(0xfeff)}${lines.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}

/**
 * `avenants.csv` (lot 112 F2) : avenants signés dans la période, montants signés (négatifs pour une
 * moins-value) et leur paiement : ajouté au solde, acompte à la signature, ou avoir de trop-perçu.
 */
export function amendmentsCsv(amendments: readonly AccountantAmendment[]): string {
  const t = ACCOUNTANT_EXPORT_TEXTS;
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  const lines = [
    [...t.amendmentHeaders],
    ...amendments.map((a) => [
      a.signedOn,
      t.amendmentNumber(a.number),
      a.quoteNumero ?? "",
      amount(a.totalHtCents),
      amount(a.totalTvaCents),
      amount(a.totalTtcCents),
      a.creditNotes.length > 0
        ? t.amendmentPayment.credit(a.creditNotes)
        : a.paymentMode === "acompte" && a.depositPercent
          ? t.amendmentPayment.acompte(a.depositPercent)
          : t.amendmentPayment.solde,
    ]),
  ];
  return `${String.fromCharCode(0xfeff)}${lines.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
