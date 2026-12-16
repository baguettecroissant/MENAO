/**
 * Export des factures de l'artisan pour son comptable (F-35) : CSV séparé par « ; », montants à
 * virgule, marque d'ordre des octets pour que les tableurs lisent les accents. Commun au site
 * (téléchargement) et à l'application (partage du fichier).
 */

export type InvoiceCsvRow = {
  numero: string;
  /** AAAA-MM-JJ. */
  issuedOn: string;
  /** Libellé du type (« Acompte », « Solde »). */
  kind: string;
  client: string;
  chantier: string;
  quoteNumero: string;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  /** Date d'encaissement (AAAA-MM-JJ), chaîne vide si inconnue (F-267). */
  paidOn: string;
  /** Mode d'encaissement (« Paiement en ligne (Stripe) »), chaîne vide si inconnu. */
  paymentMode: string;
  /** Avoir (lot 111 C2a) : montants exportés en négatif. */
  credit?: boolean;
  /**
   * Avenants de la facture (lot 112 F2) : « n° 2 » (acompte d'avenant, avoir de trop-perçu),
   * « n° 1, n° 2 » (situation ou solde qui les incluent), chaîne vide sinon. Exporté seulement
   * avec l'option `amendmentColumn` (dernière colonne).
   */
  amendment?: string;
  /**
   * Retenue de garantie de la facture (lot 114, ADR 0492), en centimes : la facture garde son
   * total, la retenue est payée un an après la réception. Exportée seulement avec l'option
   * `retentionColumn` (dernière colonne).
   */
  retentionCents?: number;
};

/** Avoir : montants à retrancher dans les exports (stockés positifs en base). */
export const isCreditNote = (kind: string) => kind === "avoir";

/** Mode d'encaissement d'un règlement noté par l'entreprise (lot 111 C1), pour l'export. */
export const SETTLEMENT_MODES: Record<string, string> = {
  virement: "Virement (noté par l'entreprise)",
  cheque: "Chèque (noté par l'entreprise)",
  especes: "Espèces (notées par l'entreprise)",
  carte_hors_menao: "Carte hors MENAO (notée par l'entreprise)",
};

/** Champ CSV entre guillemets (séparateur « ; », ouverture directe dans un tableur français). */
const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export function invoicesCsv(
  headers: readonly string[],
  rows: readonly InvoiceCsvRow[],
  options: { amendmentColumn?: boolean; retentionColumn?: boolean } = {},
): string {
  const lines = [
    [...headers],
    ...rows.map((r) => [
      r.numero,
      r.issuedOn,
      r.kind,
      r.client,
      r.chantier,
      r.quoteNumero,
      amount(r.credit ? -r.totalHtCents : r.totalHtCents),
      amount(r.credit ? -r.totalTvaCents : r.totalTvaCents),
      amount(r.credit ? -r.totalTtcCents : r.totalTtcCents),
      r.paidOn,
      r.paymentMode,
      // Colonne « Avenant » en dernier (lot 112 F2) : les colonnes d'avant gardent leur place.
      ...(options.amendmentColumn ? [r.amendment ?? ""] : []),
      // Colonne « Retenue de garantie » ensuite (lot 114), vide sans retenue.
      ...(options.retentionColumn
        ? [r.retentionCents ? amount(r.credit ? -r.retentionCents : r.retentionCents) : ""]
        : []),
    ]),
  ];
  return `${String.fromCharCode(0xfeff)}${lines.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}

/**
 * Instantané de la facture (`invoices.document`) : client, chantier, devis et date d'encaissement,
 * pour l'export. Paiement en ligne (Stripe Connect, CLAUDE.md règle 12) : `paidMode` dès que la date
 * est connue (F-267) ; règlement noté par l'entreprise (lot 111 C1) : son moyen.
 */
export function invoiceCsvParties(
  document: unknown,
  paidMode: string,
): {
  client: string;
  chantier: string;
  quoteNumero: string;
  paidOn: string;
  paymentMode: string;
} {
  const doc = (document ?? {}) as {
    client?: { first_name?: string | null; last_name?: string | null; company?: string | null };
    chantier?: { title?: string };
    quote?: { numero?: string | null };
    invoice?: { paid_on?: string | null; payment?: { method?: string } };
  };
  const method = doc.invoice?.payment?.method;
  const recorded = method ? SETTLEMENT_MODES[method] : undefined;
  const paidOn = typeof doc.invoice?.paid_on === "string" ? doc.invoice.paid_on.slice(0, 10) : "";
  return {
    client:
      doc.client?.company ||
      [doc.client?.first_name, doc.client?.last_name].filter(Boolean).join(" "),
    chantier: doc.chantier?.title ?? "",
    quoteNumero: doc.quote?.numero ?? "",
    paidOn,
    paymentMode: paidOn ? (recorded ?? paidMode) : "",
  };
}

/**
 * Avenants d'une facture, lus dans son instantané (lot 112 F2) : « n° 2 » pour un acompte d'avenant
 * ou un avoir de trop-perçu, « n° 1, n° 2 » pour une situation ou un solde qui les incluent,
 * chaîne vide sinon (factures d'avant et chantiers sans avenant).
 */
export function invoiceAmendmentLabel(document: unknown): string {
  const doc = (document ?? {}) as {
    amendment?: { number?: unknown } | null;
    amendments?: { numero?: unknown }[] | null;
    situation?: { amendments?: { number?: unknown }[] | null } | null;
  };
  const numbers = [
    doc.amendment?.number,
    ...(Array.isArray(doc.amendments) ? doc.amendments.map((a) => a?.numero) : []),
    ...(Array.isArray(doc.situation?.amendments)
      ? doc.situation.amendments.map((a) => a?.number)
      : []),
  ].filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0);
  return [...new Set(numbers)]
    .sort((a, b) => a - b)
    .map((n) => `n° ${n}`)
    .join(", ");
}

/**
 * Retenue de garantie d'une facture, lue dans son instantané (lot 114) : centimes retenus sur une
 * situation ou un solde, 0 sinon (factures d'avant, caution bancaire, devis sans retenue).
 */
export function invoiceRetentionCents(document: unknown): number {
  const doc = (document ?? {}) as {
    invoice?: { retention?: { mode?: unknown; cents?: unknown } | null } | null;
  };
  const r = doc.invoice?.retention;
  return r?.mode === "retenue" &&
    typeof r.cents === "number" &&
    Number.isInteger(r.cents) &&
    r.cents > 0
    ? r.cents
    : 0;
}
