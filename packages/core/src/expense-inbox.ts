/**
 * Pièces « À vérifier » des dépenses (F-302, ADR 0495, lot 115 C « Zéro saisie ») : tout ce qui
 * n'est pas saisi à la main (dépôt groupé, ticket d'un ouvrier, e-mail plus tard) arrive dans une
 * boîte à part (table `expense_pieces`), lu par l'IA. Rien n'y compte nulle part : une pièce ne
 * devient une dépense qu'à la validation du patron. Ici : doublons possibles, ce que « Tout
 * valider » prend, libellé de la source, chantier proposé (jamais rangé tout seul, ADR 0494).
 */
import {
  EXPENSE_CATEGORIES,
  EXPENSE_RECORD_KINDS,
  EXPENSE_LIMITS,
  EXPENSE_LINE_UNITS,
  parseExpenseChantierHint,
  type ExpenseCategory,
  type ExpenseChantierHint,
  type ExpenseRecordKind,
  type ExpenseLinePrefill,
  type ExpensePrefill,
} from "./expense-reading";
import { proposeExpenseChantier, type ExpenseChantierCandidate } from "./expenses";
import { parisDay } from "./subscription-term";

/** D'où vient la pièce (énumération `expense_piece_source`) ; « email » : prévu, pas encore branché. */
export const EXPENSE_PIECE_SOURCES = [
  "depot_groupe",
  "ticket",
  "email",
  "facture_electronique",
] as const;
export type ExpensePieceSource = (typeof EXPENSE_PIECE_SOURCES)[number];

/** Dépôt groupé : nombre de fichiers lus d'un coup, au plus. */
export const EXPENSE_BULK_MAX_FILES = 20;
/** Mot de l'ouvrier pour le patron, avec son ticket. */
export const EXPENSE_TICKET_NOTE_MAX_LENGTH = 300;

/** Pièce en attente (table `expense_pieces`) : ce que la lecture a relevé, rien d'obligatoire. */
export type ExpensePiece = {
  id: string;
  source: ExpensePieceSource;
  /** Ticket : prénom du membre de l'équipe qui l'a envoyé. */
  sender_first_name: string | null;
  /** Ticket : « Un mot pour le patron ». */
  note: string | null;
  /** Ticket : chantier indiqué par l'ouvrier. */
  chantier_id: string | null;
  /** Ce qui est écrit sur la pièce à propos du chantier (ADR 0494), jusqu'à la validation. */
  chantier_hint: ExpenseChantierHint | null;
  /** La lecture a relevé quelque chose. */
  is_read: boolean;
  title: string | null;
  supplier_name: string | null;
  reference: string | null;
  kind: ExpenseRecordKind | null;
  category: ExpenseCategory | null;
  issued_on: string | null;
  due_on: string | null;
  /** La pièce indique qu'elle est déjà réglée. */
  paid: boolean;
  total_ht_cents: number | null;
  total_tva_cents: number | null;
  lines: ExpenseLinePrefill[];
  document_mime: string | null;
  created_at: string;
};

/** Dépense déjà enregistrée, comparée aux pièces en attente. */
export type RecordedExpense = {
  supplier_name: string | null;
  reference: string | null;
  issued_on: string;
  total_ttc_cents: number;
  created_at: string;
};

/** Texte comparé sans accents ni casse : lettres et chiffres seulement. */
const fold = (value: string | null | undefined, separator: string): string =>
  (value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .trim();

/** Montant TTC de la pièce (HT + TVA), null tant qu'un des deux manque. */
export function expensePieceTtcCents(piece: {
  total_ht_cents: number | null;
  total_tva_cents: number | null;
}): number | null {
  return piece.total_ht_cents !== null && piece.total_tva_cents !== null
    ? piece.total_ht_cents + piece.total_tva_cents
    : null;
}

type Compared = {
  supplier: string;
  reference: string;
  issuedOn: string | null;
  ttcCents: number | null;
};

/** Même fournisseur, et même numéro de pièce ou même date et même montant TTC. */
function samePiece(a: Compared, b: Compared): boolean {
  if (!a.supplier || a.supplier !== b.supplier) return false;
  if (a.reference && a.reference === b.reference) return true;
  return (
    a.issuedOn !== null &&
    a.issuedOn === b.issuedOn &&
    a.ttcCents !== null &&
    a.ttcCents === b.ttcCents
  );
}

const comparedPiece = (piece: ExpensePiece): Compared => ({
  supplier: fold(piece.supplier_name, " "),
  reference: fold(piece.reference, ""),
  issuedOn: piece.issued_on,
  ttcCents: expensePieceTtcCents(piece),
});

/** Doublon possible : d'une dépense enregistrée (et son jour d'enregistrement), ou d'une autre pièce. */
export type ExpensePieceDuplicate = { of: "depense"; recordedOn: string } | { of: "piece" };

/**
 * Alerte de doublon d'une pièce en attente : même fournisseur et même numéro de pièce, ou même
 * fournisseur, même date et même montant TTC, qu'une dépense déjà enregistrée ou qu'une autre
 * pièce en attente. Comparaison sans accents ni casse ; une pièce sans fournisseur lu n'est jamais
 * un doublon. Ce n'est qu'une alerte : le patron tranche.
 */
export function expensePieceDuplicate(
  piece: ExpensePiece,
  expenses: readonly RecordedExpense[],
  pieces: readonly ExpensePiece[],
): ExpensePieceDuplicate | null {
  const mine = comparedPiece(piece);
  if (!mine.supplier) return null;
  const recorded = expenses.find((expense) =>
    samePiece(mine, {
      supplier: fold(expense.supplier_name, " "),
      reference: fold(expense.reference, ""),
      issuedOn: expense.issued_on,
      ttcCents: expense.total_ttc_cents,
    }),
  );
  if (recorded) return { of: "depense", recordedOn: parisDay(recorded.created_at) };
  return pieces.some((other) => other.id !== piece.id && samePiece(mine, comparedPiece(other)))
    ? { of: "piece" }
    : null;
}

/** Titre de la dépense créée à la validation : celui lu sur la pièce, sinon le fournisseur. */
export function expensePieceTitle(piece: {
  title: string | null;
  supplier_name: string | null;
}): string | null {
  return piece.title?.trim() || piece.supplier_name?.trim() || null;
}

/**
 * La pièce peut-elle devenir une dépense telle quelle ? Il faut un titre (ou un fournisseur), une
 * date et les montants HT et TVA ; sinon le patron l'ouvre et la complète.
 */
export function expensePieceComplete(piece: ExpensePiece): boolean {
  return (
    expensePieceTitle(piece) !== null &&
    piece.issued_on !== null &&
    expensePieceTtcCents(piece) !== null
  );
}

export type ExpensePieceAlert = { duplicate: ExpensePieceDuplicate | null; incomplete: boolean };

/** Alertes d'une ligne de « À vérifier ». */
export function expensePieceAlert(
  piece: ExpensePiece,
  expenses: readonly RecordedExpense[],
  pieces: readonly ExpensePiece[],
): ExpensePieceAlert {
  return {
    duplicate: expensePieceDuplicate(piece, expenses, pieces),
    incomplete: !expensePieceComplete(piece),
  };
}

/**
 * « Tout valider » : les pièces sans alerte seulement, dans l'ordre de la liste. Un doublon
 * possible ou une pièce à compléter n'est jamais validé d'un coup.
 */
export function bulkValidatablePieces(
  pieces: readonly ExpensePiece[],
  expenses: readonly RecordedExpense[],
): ExpensePiece[] {
  return pieces.filter((piece) => {
    const alert = expensePieceAlert(piece, expenses, pieces);
    return !alert.incomplete && alert.duplicate === null;
  });
}

/** Pastille de « À vérifier » et nombre de « Tout valider (n) ». */
export function expenseInboxCounts(
  pieces: readonly ExpensePiece[],
  expenses: readonly RecordedExpense[],
): { pending: number; validatable: number } {
  return { pending: pieces.length, validatable: bulkValidatablePieces(pieces, expenses).length };
}

/** Textes de la source, fournis par l'écran (i18n du site ou de l'appli). */
export type ExpensePieceSourceLabels = {
  depot_groupe: string;
  email: string;
  /** Reçue par la plateforme agréée (lot 119). */
  facture_electronique: string;
  ticket: (firstName: string) => string;
  /** Ticket dont l'auteur n'a pas de prénom connu (compte retiré de l'équipe). */
  ticketAnonymous: string;
};

/** « Dépôt groupé », « Reçue par e-mail », « Envoyée par Karim ». */
export function expensePieceSourceLabel(
  piece: { source: ExpensePieceSource; sender_first_name: string | null },
  labels: ExpensePieceSourceLabels,
): string {
  if (piece.source !== "ticket") return labels[piece.source];
  const firstName = piece.sender_first_name?.trim();
  return firstName ? labels.ticket(firstName) : labels.ticketAnonymous;
}

/**
 * Chantier proposé pour une pièce, jamais rangé tout seul (ADR 0494) : celui que l'ouvrier a
 * indiqué avec son ticket, sinon celui que désigne ce qui est écrit sur la pièce
 * (`proposeExpenseChantier`) ; null : « À classer ». `hint` : ce qui a servi au rapprochement.
 */
export function expensePieceChantier(
  piece: Pick<ExpensePiece, "chantier_id" | "chantier_hint">,
  chantiers: readonly ExpenseChantierCandidate[],
): { chantierId: string | null; hint: ExpenseChantierHint | null } {
  if (piece.chantier_id) {
    const known = chantiers.some((chantier) => chantier.id === piece.chantier_id);
    return { chantierId: known ? piece.chantier_id : null, hint: null };
  }
  const proposal = proposeExpenseChantier(piece.chantier_hint, chantiers);
  return proposal
    ? { chantierId: proposal.chantierId, hint: proposal.hint }
    : { chantierId: null, hint: null };
}

/** Champs du formulaire de dépense à l'ouverture d'une pièce (comme après une lecture). */
export function expensePiecePrefill(piece: ExpensePiece): ExpensePrefill {
  return {
    // L'avoir reçu ne se choisit pas dans le formulaire : ses montants sont verrouillés (ADR 0503).
    ...(piece.kind && piece.kind !== "avoir" && { kind: piece.kind }),
    ...(piece.supplier_name && { supplierName: piece.supplier_name }),
    ...(piece.reference && { reference: piece.reference }),
    ...(piece.issued_on && { issuedOn: piece.issued_on }),
    ...(piece.due_on && { dueOn: piece.due_on }),
    ...(piece.total_ht_cents !== null && { totalHtCents: piece.total_ht_cents }),
    ...(piece.total_tva_cents !== null && { totalTvaCents: piece.total_tva_cents }),
    ...(piece.category && { category: piece.category }),
    ...(piece.title && { title: piece.title }),
    ...(piece.paid && { paid: true as const }),
    ...(piece.paid && piece.issued_on && { paidOn: piece.issued_on }),
  };
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;
const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
/** Total d'une pièce : négatif pour l'avoir d'un fournisseur (la base garantit le signe). */
const signedAmount = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

function parseLine(value: unknown): ExpenseLinePrefill | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const designation = text(raw.designation);
  if (!designation) return null;
  return {
    designation,
    reference: text(raw.reference),
    quantityMilli: amount(raw.quantity_milli) || null,
    unit: EXPENSE_LINE_UNITS.find((unit) => unit === raw.unit) ?? null,
    unitPriceHtCents: amount(raw.unit_price_ht_cents),
    totalHtCents: amount(raw.total_ht_cents),
  };
}

/** Lignes de `expense_pieces` (colonnes jsonb comprises) relues ; une ligne inattendue est écartée. */
export function parseExpensePieces(rows: unknown): ExpensePiece[] {
  if (!Array.isArray(rows)) return [];
  const pieces: ExpensePiece[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const raw = row as Record<string, unknown>;
    const source = EXPENSE_PIECE_SOURCES.find((s) => s === raw.source);
    if (typeof raw.id !== "string" || !source || typeof raw.created_at !== "string") continue;
    pieces.push({
      id: raw.id,
      source,
      sender_first_name: text(raw.sender_first_name),
      note: text(raw.note),
      chantier_id: text(raw.chantier_id),
      chantier_hint: parseExpenseChantierHint(raw.chantier_hint) ?? null,
      is_read: raw.is_read === true,
      title: text(raw.title),
      supplier_name: text(raw.supplier_name),
      reference: text(raw.reference),
      kind: EXPENSE_RECORD_KINDS.find((kind) => kind === raw.kind) ?? null,
      category: EXPENSE_CATEGORIES.find((category) => category === raw.category) ?? null,
      issued_on: text(raw.issued_on),
      due_on: text(raw.due_on),
      paid: raw.paid === true,
      total_ht_cents: signedAmount(raw.total_ht_cents),
      total_tva_cents: signedAmount(raw.total_tva_cents),
      lines: (Array.isArray(raw.lines) ? raw.lines : [])
        .map(parseLine)
        .filter((line): line is ExpenseLinePrefill => line !== null)
        .slice(0, EXPENSE_LIMITS.maxLines),
      document_mime: text(raw.document_mime),
      created_at: raw.created_at,
    });
  }
  return pieces;
}
