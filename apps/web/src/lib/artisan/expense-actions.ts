"use server";

import {
  EINVOICE_REFUSAL_REASONS,
  EXPENSE_FORM_ORIGINS,
  bulkValidatablePieces,
  parisToday,
  parseExpenseChantierHint,
  type ExpenseChantierHint,
  type ExpenseLinePrefill,
  type ExpensePrefill,
  type ExpenseReadingWarning,
} from "@menao/core";
import { expenseFormSchema, expenseLinesSchema } from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { fetchExpenseInbox } from "./money-data";
import { requireArtisan } from "./requests";

const UPLOAD_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

type Client = Awaited<ReturnType<typeof requireArtisan>>["supabase"];

/** Ce qui vient du fournisseur sur une facture électronique (lot 119, ADR 0503). */
type ReceivedFields = {
  supplier_name: string | null;
  reference: string | null;
  kind: string | null;
  issued_on: string | null;
  total_ht_cents: number | null;
  total_tva_cents: number | null;
};

const RECEIVED_COLUMNS =
  "supplier_name, reference, kind, issued_on, total_ht_cents, total_tva_cents";

/**
 * Facture électronique ouverte (pièce « À vérifier ») ou dépense qui en vient : ses champs
 * verrouillés, relus en base (jamais pris du formulaire). Null pour toute autre pièce ou dépense.
 */
async function receivedFields(
  supabase: Client,
  pieceId: string,
  expenseId: string | null,
): Promise<ReceivedFields | null> {
  if (pieceId) {
    const { data } = await supabase
      .from("expense_pieces")
      .select(`source, ${RECEIVED_COLUMNS}`)
      .eq("id", pieceId)
      .maybeSingle();
    return data?.source === "facture_electronique" ? data : null;
  }
  if (!expenseId) return null;
  const { data } = await supabase
    .from("expenses")
    .select(`origin, ${RECEIVED_COLUMNS}`)
    .eq("id", expenseId)
    .maybeSingle();
  return data?.origin === "facture_electronique" ? data : null;
}

/**
 * Pièces « À vérifier » validées (F-305) : leur fichier rejoint le dossier des dépenses saisies
 * (expense-inbox, action « ranger »). Un échec n'empêche rien : la dépense garde sa pièce, rangée
 * sous « a-verifier ».
 */
async function fileValidatedPieces(supabase: Client, expenseIds: string[]): Promise<void> {
  if (expenseIds.length === 0) return;
  await supabase.functions.invoke("expense-inbox", {
    method: "POST",
    body: { action: "ranger", expenseIds },
  });
}

export type ExpenseReadResult =
  | {
      status: "ok";
      fields: ExpensePrefill;
      lines: ExpenseLinePrefill[];
      warnings: ExpenseReadingWarning[];
      /** Ce que la pièce dit du chantier (F-301) : sert à proposer un chantier, jamais enregistré. */
      chantierHint?: ExpenseChantierHint;
    }
  | { status: "unavailable" };

/**
 * Lecture d'une pièce déjà déposée dans « uploads » (F-62), par l'Edge Function read-expense :
 * champs à pré-remplir, lignes et alertes. En cas d'échec, l'artisan remplit les champs.
 */
export async function readExpense(path: string): Promise<ExpenseReadResult> {
  if (typeof path !== "string" || !UPLOAD_PATH.test(path)) return { status: "unavailable" };
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke<{
    status: string;
    fields?: ExpensePrefill;
    lines?: ExpenseLinePrefill[];
    warnings?: ExpenseReadingWarning[];
    chantierHint?: unknown;
  }>("read-expense", { method: "POST", body: { path } });
  if (error || data?.status !== "ok") return { status: "unavailable" };
  return {
    status: "ok",
    fields: data.fields ?? {},
    lines: data.lines ?? [],
    warnings: data.warnings ?? [],
    chantierHint: parseExpenseChantierHint(data.chantierHint),
  };
}

const FIELDS = [
  "title",
  "supplierName",
  "reference",
  "kind",
  "category",
  "issuedOn",
  "dueOn",
  "paidOn",
  "chantierId",
  "totalHt",
  "totalTva",
  "notes",
] as const;

/**
 * Création (`expenseId` null) ou modification d'une dépense (F-62), puis rangement de la pièce
 * choisie par process-upload. Les valeurs saisies sont renvoyées avec les erreurs : React vide le
 * formulaire après l'envoi.
 */
export async function saveExpense(
  expenseId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (expenseId !== null && !z.uuid().safeParse(expenseId).success) {
    return { error: fr.errors.generic };
  }
  const values: Record<string, string> = Object.fromEntries(
    FIELDS.map((name) => [name, text(formData, name) ?? ""]),
  );
  values.paid = checkbox(formData, "paid") ? "on" : "";
  // Pièce « À vérifier » ouverte et corrigée (F-302) : l'enregistrer la valide.
  const pieceId = expenseId === null ? (text(formData, "pieceId") ?? "") : "";
  if (pieceId && !z.uuid().safeParse(pieceId).success) return { error: fr.errors.generic, values };
  const { supabase } = await requireArtisan();
  // Facture électronique (lot 119) : fournisseur, numéro, type, date et montants viennent de la
  // base ; le formulaire ne vérifie que le reste (montants et type remplacés pour le contrôle).
  const received = await receivedFields(supabase, pieceId, expenseId);
  const checked = received
    ? {
        ...values,
        supplierName: received.supplier_name ?? "",
        reference: received.reference ?? "",
        issuedOn: received.issued_on ?? "",
        kind: "facture",
        totalHt: "0",
        totalTva: "0",
      }
    : values;
  // Case « Déjà payée » sans date : payée aujourd'hui.
  const paidOn = values.paid ? values.paidOn || parisToday() : "";
  const parsed = expenseFormSchema.safeParse({ ...checked, paidOn });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }
  let lines: unknown;
  try {
    lines = JSON.parse(text(formData, "lines") || "[]");
  } catch {
    return { error: fr.errors.generic, values };
  }
  const parsedLines = expenseLinesSchema.safeParse(lines);
  if (!parsedLines.success) return { error: fr.errors.generic, values };
  const documentPath = text(formData, "documentPath") ?? "";
  if (documentPath && !UPLOAD_PATH.test(documentPath)) return { error: fr.errors.generic, values };

  const form = parsed.data;
  // Pièce lue par l'IA (F-269) : origine enregistrée, jamais rétrogradée à la modification.
  const origin = EXPENSE_FORM_ORIGINS.find((o) => o === text(formData, "origin")) ?? "manuelle";
  const expense = {
    title: form.title,
    supplier_name: form.supplierName,
    reference: form.reference,
    kind: form.kind,
    category: form.category,
    issued_on: form.issuedOn,
    due_on: form.dueOn,
    paid_on: form.paidOn,
    chantier_id: form.chantierId,
    total_ht_cents: form.totalHtCents,
    total_tva_cents: form.totalTvaCents,
    notes: form.notes,
    origin,
    // Repris tels quels : la base les impose de toute façon (validation et déclencheur).
    ...(received && {
      supplier_name: received.supplier_name,
      reference: received.reference,
      kind: received.kind,
      issued_on: received.issued_on,
      total_ht_cents: received.total_ht_cents,
      total_tva_cents: received.total_tva_cents,
    }),
  };
  const expenseLines = parsedLines.data.map((line) => ({
    designation: line.designation,
    reference: line.reference,
    quantity_milli: line.quantityMilli,
    unit: line.unit,
    unit_price_ht_cents: line.unitPriceHtCents,
    total_ht_cents: line.totalHtCents,
  }));
  const { data: id, error } = pieceId
    ? await supabase.rpc("artisan_validate_expense_piece", {
        p_piece_id: pieceId,
        p_chantier_id: form.chantierId as string,
        p_expense: expense,
        p_lines: expenseLines,
      })
    : await supabase.rpc("artisan_save_expense", {
        p_expense_id: expenseId as string,
        p_expense: expense,
        // Lignes d'une facture électronique : gardées telles qu'elles sont (null : inchangées).
        p_lines: received ? null : expenseLines,
      });
  if (error || !id) return { error: fr.errors.generic, values };
  // Pièce validée sans nouveau fichier : le sien quitte « a-verifier » (process-upload le remplace
  // sinon).
  if (pieceId && !documentPath) await fileValidatedPieces(supabase, [id]);

  let documentFailed = false;
  if (documentPath) {
    const { data, error: uploadError } = await supabase.functions.invoke<{ status: string }>(
      "process-upload",
      { method: "POST", body: { purpose: "expense_document", path: documentPath, expenseId: id } },
    );
    documentFailed = !!uploadError || data?.status !== "ok";
  }
  revalidatePath("/pro/depenses");
  redirect(`/pro/depenses/${id}${documentFailed ? "?piece=echec" : ""}` as AnyRoute);
}

export type ExpenseActionResult = { ok: true } | { ok: false; error: string };

const refused: ExpenseActionResult = { ok: false, error: fr.pro.expenses.detail.actionFailed };

/** « Marquer comme payée » (aujourd'hui) ou « Marquer comme non payée ». */
export async function setExpensePaid(
  expenseId: string,
  paid: boolean,
): Promise<ExpenseActionResult> {
  if (!z.uuid().safeParse(expenseId).success) return refused;
  const { supabase } = await requireArtisan();
  const { data: found, error } = await supabase.rpc("artisan_set_expense_paid", {
    p_expense_id: expenseId,
    p_paid_on: (paid ? parisToday() : null) as string,
  });
  if (error || !found) return refused;
  revalidatePath("/pro/depenses");
  revalidatePath(`/pro/depenses/${expenseId}`);
  return { ok: true };
}

/** Suppression définitive de la dépense et de sa pièce ; retour à la liste une fois faite. */
export async function deleteExpense(expenseId: string): Promise<ExpenseActionResult> {
  if (!z.uuid().safeParse(expenseId).success) return refused;
  const { supabase } = await requireArtisan();
  const { data: path, error } = await supabase.rpc("artisan_delete_expense", {
    p_expense_id: expenseId,
  });
  if (error) return refused;
  if (path) await supabase.storage.from("expense-documents").remove([path]);
  revalidatePath("/pro/depenses");
  redirect("/pro/depenses");
}

export type ExpensePieceDepositStatus = "ok" | "rate_limited" | "failed";

/**
 * Dépôt groupé (F-302, ADR 0495) : une pièce déjà déposée dans « uploads » part dans « À vérifier »
 * par l'Edge Function expense-inbox, qui la range et la fait lire. Appelée fichier par fichier.
 */
export async function depositExpensePiece(path: string): Promise<ExpensePieceDepositStatus> {
  if (typeof path !== "string" || !UPLOAD_PATH.test(path)) return "failed";
  const { supabase } = await requireArtisan();
  const { data, error } = await supabase.functions.invoke<{ status: string }>("expense-inbox", {
    method: "POST",
    body: { path, source: "depot_groupe" },
  });
  if (!error && data?.status === "ok") {
    revalidatePath("/pro/depenses");
    return "ok";
  }
  // Trop de dépôts en une heure : dit à part, les fichiers suivants ne passeront pas non plus.
  return error instanceof FunctionsHttpError && error.context.status === 429
    ? "rate_limited"
    : "failed";
}

const pieceChoice = z.object({ id: z.uuid(), chantierId: z.uuid().nullable() });

/**
 * « Valider » une pièce telle qu'elle a été lue, sur le chantier affiché (null : « À classer ») :
 * elle devient une dépense. Renvoie false si elle n'a pas pu être validée (pièce incomplète…).
 */
export async function validateExpensePiece(
  pieceId: string,
  chantierId: string | null,
): Promise<boolean> {
  const choice = pieceChoice.safeParse({ id: pieceId, chantierId });
  if (!choice.success) return false;
  const { supabase } = await requireArtisan();
  const { data: id, error } = await supabase.rpc("artisan_validate_expense_piece", {
    p_piece_id: choice.data.id,
    p_chantier_id: choice.data.chantierId as string,
    p_expense: null,
    p_lines: null,
  });
  if (!error && id) await fileValidatedPieces(supabase, [id]);
  revalidatePath("/pro/depenses");
  return !error && !!id;
}

/**
 * « Tout valider » : seulement les pièces sans alerte, recalculées ici (bulkValidatablePieces) ; un
 * doublon possible ou une pièce à compléter n'est jamais validé d'un coup, même s'il est demandé.
 * Renvoie le nombre de pièces validées.
 */
export async function validateExpensePieces(
  choices: { id: string; chantierId: string | null }[],
): Promise<number> {
  const parsed = z.array(pieceChoice).max(300).safeParse(choices);
  if (!parsed.success) return 0;
  const { supabase } = await requireArtisan();
  const inbox = await fetchExpenseInbox(supabase);
  const allowed = new Set(bulkValidatablePieces(inbox.pieces, inbox.recorded).map((p) => p.id));
  const validated: string[] = [];
  for (const choice of parsed.data) {
    if (!allowed.has(choice.id)) continue;
    const { data: id, error } = await supabase.rpc("artisan_validate_expense_piece", {
      p_piece_id: choice.id,
      p_chantier_id: choice.chantierId as string,
      p_expense: null,
      p_lines: null,
    });
    if (!error && id) validated.push(id);
  }
  await fileValidatedPieces(supabase, validated);
  revalidatePath("/pro/depenses");
  return validated.length;
}

/** « Écarter » : la pièce quitte la boîte et son fichier est supprimé. */
export async function dismissExpensePiece(pieceId: string): Promise<boolean> {
  if (!z.uuid().safeParse(pieceId).success) return false;
  const { supabase } = await requireArtisan();
  const { data: path, error } = await supabase.rpc("artisan_dismiss_expense_piece", {
    p_piece_id: pieceId,
  });
  if (error) return false;
  if (path) await supabase.storage.from("expense-documents").remove([path]);
  revalidatePath("/pro/depenses");
  return true;
}

const refusal = z.object({
  pieceId: z.uuid(),
  reason: z.enum(EINVOICE_REFUSAL_REASONS),
  note: z.string().trim().max(300),
});

/**
 * « Refuser la facture » (lot 119, F-312, ADR 0503) : une facture électronique ne s'écarte pas.
 * Elle quitte la boîte, reste au registre marquée refusée (le statut part au fournisseur par la
 * plateforme) ; son PDF lisible est retiré comme à l'écart, le fichier d'origine reste.
 */
export async function refuseEInvoice(
  pieceId: string,
  reason: string,
  note: string,
): Promise<boolean> {
  const parsed = refusal.safeParse({ pieceId, reason, note });
  if (!parsed.success) return false;
  const { supabase } = await requireArtisan();
  const { data: path, error } = await supabase.rpc("artisan_refuse_einvoice", {
    p_piece_id: parsed.data.pieceId,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note,
  });
  if (error) return false;
  if (path) await supabase.storage.from("expense-documents").remove([path]);
  revalidatePath("/pro/depenses");
  return true;
}
