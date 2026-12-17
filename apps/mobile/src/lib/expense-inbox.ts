import {
  EXPENSE_BULK_MAX_FILES,
  bulkValidatablePieces,
  expenseChantierOption,
  expenseInboundAddress,
  expensePieceChantier,
  parseExpensePieces,
  type EInvoiceRefusalReason,
  type ExpenseChantierOption,
  type ExpensePiece,
  type RecordedExpense,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { examplesActive } from "./examples";
import { depositPhoto, type PickedPhoto } from "./photos";
import { supabase } from "./supabase";

/**
 * Pièces « À vérifier » des dépenses (F-302, ADR 0495), comme sur le site : ce qui arrive sans
 * saisie (dépôt groupé du patron, ticket d'un membre de l'équipe) attend la validation du patron et
 * ne compte nulle part d'ici là. Le patron seul les lit (RLS).
 */
const COLUMNS =
  "id, source, sender_first_name, note, chantier_id, chantier_hint, is_read, title, supplier_name, reference, kind, category, issued_on, due_on, paid, total_ht_cents, total_tva_cents, lines, document_mime, created_at";

export type ExpenseInbox = {
  pieces: ExpensePiece[];
  /** Dépenses enregistrées, pour l'alerte de doublon. */
  recorded: RecordedExpense[];
  /** Chantiers de l'artisan, pour le chantier proposé. */
  chantiers: ExpenseChantierOption[];
};

const EMPTY: ExpenseInbox = { pieces: [], recorded: [], chantiers: [] };

/** Pièces en attente, les plus récentes d'abord. Rien dans les exemples ni en cas d'erreur. */
export async function loadExpenseInbox(): Promise<ExpenseInbox> {
  if (examplesActive()) return EMPTY;
  const { data, error } = await supabase
    .from("expense_pieces")
    .select(COLUMNS)
    .order("created_at", { ascending: false });
  const pieces = error ? [] : parseExpensePieces(data);
  if (pieces.length === 0) return EMPTY;
  const [{ data: expenses }, { data: chantiers }] = await Promise.all([
    supabase
      .from("expenses")
      .select(
        "supplier_name, reference, issued_on, total_ht_cents, total_tva_cents, total_ttc_cents, created_at",
      ),
    supabase.rpc("artisan_chantiers"),
  ]);
  return {
    pieces,
    recorded: (expenses ?? []).map((expense) => ({
      supplier_name: expense.supplier_name,
      reference: expense.reference,
      issued_on: expense.issued_on,
      total_ttc_cents: expense.total_ttc_cents ?? expense.total_ht_cents + expense.total_tva_cents,
      created_at: expense.created_at,
    })),
    chantiers: (chantiers ?? []).map(expenseChantierOption),
  };
}

/**
 * Adresse e-mail de transfert des factures (F-304, ADR 0497), comme sur le site : créée à la
 * première demande. Null tant que la réception n'est pas en service (réglage en base), pour tout
 * autre compte que le patron, dans les exemples et en cas d'erreur : la carte n'est pas affichée.
 */
export async function loadExpenseInboundAddress(): Promise<string | null> {
  if (examplesActive()) return null;
  const { data, error } = await supabase.rpc("artisan_expense_inbound_address");
  return !error && typeof data === "string" && data !== ""
    ? expenseInboundAddress(data, process.env.EXPO_PUBLIC_EXPENSE_INBOUND_DOMAIN)
    : null;
}

/** Une pièce ouverte pour être corrigée, avec l'URL signée de son fichier (10 minutes). */
export async function loadExpensePieceView(id: string): Promise<{
  piece: ExpensePiece;
  documentUrl: string | null;
  /** Facture électronique : URL signée du fichier d'origine (null sinon). */
  originalUrl: string | null;
  chantiers: ExpenseChantierOption[];
} | null> {
  const [{ data }, { data: chantiers }] = await Promise.all([
    supabase.from("expense_pieces").select(`${COLUMNS}, document_path`).eq("id", id).maybeSingle(),
    supabase.rpc("artisan_chantiers"),
  ]);
  const piece = parseExpensePieces(data ? [data] : [])[0];
  if (!data || !piece) return null;
  const [{ data: signed }, originalUrl] = await Promise.all([
    supabase.storage.from("expense-documents").createSignedUrl(data.document_path, 600),
    // Facture électronique (lot 119) : le fichier reçu du fournisseur.
    piece.source === "facture_electronique"
      ? loadEInvoiceOriginalUrl({ pieceId: piece.id })
      : Promise.resolve(null),
  ]);
  return {
    piece,
    documentUrl: signed?.signedUrl ?? null,
    originalUrl,
    chantiers: (chantiers ?? []).map(expenseChantierOption),
  };
}

export type PieceDepositStatus = "ok" | "rate_limited" | "failed";

async function depositPiece(
  photo: PickedPhoto,
  body: { source: "depot_groupe" } | { source: "ticket"; chantierId: string; note: string },
): Promise<PieceDepositStatus> {
  const deposited = await depositPhoto("expense_document", photo);
  if (!("path" in deposited)) return "failed";
  // La réponse ne dit que « reçu » : jamais ce qui a été lu.
  const { data, error } = await supabase.functions.invoke<{ status: string }>("expense-inbox", {
    body: { ...body, path: deposited.path },
  });
  if (!error && data?.status === "ok") return "ok";
  return error instanceof FunctionsHttpError && error.context.status === 429
    ? "rate_limited"
    : "failed";
}

/**
 * Dépôt groupé depuis la photothèque : jusqu'à 20 photos, envoyées et lues une par une. Renvoie le
 * nombre d'échecs, et si la limite horaire a arrêté le dépôt.
 */
export async function depositExpensePieces(
  photos: readonly PickedPhoto[],
  onProgress: (done: number, total: number) => void,
): Promise<{ failed: number; rateLimited: boolean }> {
  const list = photos.slice(0, EXPENSE_BULK_MAX_FILES);
  let failed = 0;
  for (const [index, photo] of list.entries()) {
    onProgress(index + 1, list.length);
    const status = await depositPiece(photo, { source: "depot_groupe" });
    if (status === "rate_limited") return { failed, rateLimited: true };
    if (status !== "ok") failed += 1;
  }
  return { failed, rateLimited: false };
}

/** Ticket d'un chef d'équipe ou d'un ouvrier, pour un de ses chantiers. */
export function sendExpenseTicket(
  photo: PickedPhoto,
  chantierId: string,
  note: string,
): Promise<PieceDepositStatus> {
  return depositPiece(photo, { source: "ticket", chantierId, note });
}

/**
 * Pièces « À vérifier » validées (F-305), comme sur le site : leur fichier rejoint le dossier des
 * dépenses saisies (expense-inbox, action « ranger »). Un échec n'empêche rien : la dépense garde
 * sa pièce, rangée sous « a-verifier ».
 */
export async function fileValidatedPieces(expenseIds: readonly string[]): Promise<void> {
  if (expenseIds.length === 0) return;
  await supabase.functions.invoke("expense-inbox", {
    method: "POST",
    body: { action: "ranger", expenseIds },
  });
}

/** Validation seule, sans rangement du fichier (« Tout valider » range tout à la fin). */
async function validatePiece(pieceId: string, chantierId: string | null): Promise<string | null> {
  const { data, error } = await supabase.rpc("artisan_validate_expense_piece", {
    p_piece_id: pieceId,
    p_chantier_id: chantierId as string,
    p_expense: null,
    p_lines: null,
  });
  return !error && data ? data : null;
}

/** « Valider » une pièce telle qu'elle a été lue, sur le chantier affiché (null : « À classer »). */
export async function validateExpensePiece(
  pieceId: string,
  chantierId: string | null,
): Promise<boolean> {
  const id = await validatePiece(pieceId, chantierId);
  if (id) await fileValidatedPieces([id]);
  return id !== null;
}

/**
 * « Tout valider » : la boîte est relue, puis seules les pièces sans alerte sont validées
 * (bulkValidatablePieces) ; un doublon possible ou une pièce à compléter ne l'est jamais d'un coup.
 * Renvoie le nombre de dépenses créées.
 */
export async function validateAllExpensePieces(): Promise<number> {
  const inbox = await loadExpenseInbox();
  const validated: string[] = [];
  for (const piece of bulkValidatablePieces(inbox.pieces, inbox.recorded)) {
    const { chantierId } = expensePieceChantier(piece, inbox.chantiers);
    const id = await validatePiece(piece.id, chantierId);
    if (id) validated.push(id);
  }
  await fileValidatedPieces(validated);
  return validated.length;
}

/** « Écarter » : la pièce quitte la boîte et son fichier est supprimé. */
export async function dismissExpensePiece(pieceId: string): Promise<boolean> {
  const { data: path, error } = await supabase.rpc("artisan_dismiss_expense_piece", {
    p_piece_id: pieceId,
  });
  if (error) return false;
  if (path) await supabase.storage.from("expense-documents").remove([path]);
  return true;
}

/** Chantiers où ce compte peut envoyer un ticket : ceux qu'il voit, encore ouverts. */
export async function loadTicketChantiers(): Promise<ExpenseChantierOption[]> {
  const { data } = await supabase.rpc("artisan_chantiers");
  const closed = new Set(["cloture", "annule", "devis_refuse"]);
  return (data ?? []).filter((c) => !closed.has(c.status)).map(expenseChantierOption);
}

/**
 * « Refuser la facture » (lot 119, F-312, ADR 0503), comme sur le site : une facture électronique
 * ne s'écarte pas. Elle quitte la boîte et reste au registre, marquée refusée (le statut part au
 * fournisseur par la plateforme) ; son PDF lisible est retiré comme à l'écart.
 */
export async function refuseEInvoice(
  pieceId: string,
  reason: EInvoiceRefusalReason,
  note: string,
): Promise<boolean> {
  const { data: path, error } = await supabase.rpc("artisan_refuse_einvoice", {
    p_piece_id: pieceId,
    p_reason: reason,
    p_note: note.trim().slice(0, 300),
  });
  if (error) return false;
  if (path) await supabase.storage.from("expense-documents").remove([path]);
  return true;
}

/**
 * « Fichier d'origine » d'une facture électronique (lot 119), comme sur le site : URL signée de
 * 10 minutes du fichier reçu, trouvé au registre par sa pièce ou sa dépense. Le patron seul (RLS) ;
 * null pour tout autre compte et toute autre pièce.
 */
export async function loadEInvoiceOriginalUrl(
  of: { pieceId: string } | { expenseId: string },
): Promise<string | null> {
  const query = supabase.from("received_einvoices").select("original_path");
  const { data } = await (
    "pieceId" in of ? query.eq("piece_id", of.pieceId) : query.eq("expense_id", of.expenseId)
  )
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await supabase.storage
    .from("einvoice-originals")
    .createSignedUrl(data.original_path, 600);
  return signed?.signedUrl ?? null;
}
