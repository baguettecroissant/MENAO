"use server";

import {
  PAYMENT_KINDS,
  QUOTE_UNITS,
  SETTLEMENT_METHODS,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
} from "@menao/core";
import { paymentDefaultsSchema } from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

const t = fr.pro.moneyOverview;
// Lot 104 (ADR 0447) : le suivi est dans la Vue d'ensemble d'Argent.
const PATH = "/pro/argent";

const reminderSchema = z.object({
  chantierId: z.uuid(),
  kind: z.enum(PAYMENT_KINDS),
});

/** « Relancer » (ADR 0238) : rappel au client d'un acompte ou d'un solde dû, au nom de l'artisan. */
export async function sendPaymentReminder(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = reminderSchema.safeParse({
    chantierId: text(formData, "chantierId"),
    kind: text(formData, "kind"),
  });
  if (!parsed.success) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_send_payment_reminder", {
    p_chantier_id: parsed.data.chantierId,
    p_kind: parsed.data.kind,
  });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  revalidatePath(PATH);
  return { success: t.reminded };
}

/** « Relancer » un devis envoyé (F-454, ADR 0616) : au plus une fois tous les 3 jours. */
export async function remindQuote(
  quoteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_remind_quote", { p_quote_id: quoteId });
  if (!error) return { ok: true };
  return {
    ok: false,
    error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
  };
}

/** « Relances automatiques » (ADR 0238), désactivées par défaut. */
export async function setAutoReminders(_prev: FormState, formData: FormData): Promise<FormState> {
  const enabled = checkbox(formData, "auto");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_payment_reminders_auto", { p_enabled: enabled });
  if (error) return { error: error.code === "42501" ? error.message : fr.errors.generic };
  revalidatePath(PATH);
  return { success: enabled ? t.autoOn : t.autoOff };
}

/** « Mes paiements » (F-146) : échéancier par défaut, proposé à chaque devis. */
export async function savePaymentDefaults(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    depositPercent: text(formData, "depositPercent") ?? "",
    startPercent: text(formData, "startPercent") ?? "",
  };
  const parsed = paymentDefaultsSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_payment_defaults", {
    p_deposit_percent: parsed.data.depositPercent,
    p_start_percent: parsed.data.startPercent,
  });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      values,
    };
  }
  revalidatePath("/pro/devis/reglages");
  return { success: fr.pro.payments.saved, values };
}

const settlementSchema = z.object({
  id: z.uuid(),
  chantierId: z.uuid(),
  kind: z.enum(PAYMENT_KINDS),
  method: z.enum(SETTLEMENT_METHODS),
  receivedOn: z.iso.date(),
  reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH).optional(),
  // Acompte d'un avenant signé (lot 112 F2) : son avenant.
  amendmentId: z.uuid().optional(),
});

export type SettlementResult = { ok: true; numero: string | null } | { ok: false; error: string };

/**
 * « J'ai reçu le règlement » (lot 111 C1, ADR 0481) : virement, chèque, espèces ou carte hors
 * MENAO notés par l'entreprise ; facture et étape du chantier comme après un paiement par carte.
 * L'identifiant vient de l'écran : un second envoi ne crée rien de plus.
 */
export async function recordSettlement(input: {
  id: string;
  chantierId: string;
  kind: string;
  method: string;
  receivedOn: string;
  reference?: string;
  amendmentId?: string;
}): Promise<SettlementResult> {
  const parsed = settlementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_record_settlement", {
    p_id: parsed.data.id,
    p_chantier_id: parsed.data.chantierId,
    p_kind: parsed.data.kind,
    p_method: parsed.data.method,
    p_received_on: parsed.data.receivedOn,
    p_reference: parsed.data.reference?.trim() || undefined,
    ...(parsed.data.amendmentId ? { p_amendment_id: parsed.data.amendmentId } : {}),
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  revalidatePath(PATH);
  if (parsed.data.amendmentId) revalidatePath(`/pro/chantiers/${parsed.data.chantierId}`, "layout");
  const numero = (data as { numero?: string | null } | null)?.numero ?? null;
  return { ok: true, numero };
}

const receptionSchema = z.object({
  chantierId: z.uuid(),
  receivedOn: z.iso.date(),
  reserves: z.string().max(1000).optional(),
});

/** Réception (ou levée des réserves) notée par l'entreprise, chantiers du carnet (lot 111 C1). */
export async function recordReception(input: {
  chantierId: string;
  receivedOn: string;
  reserves?: string;
}): Promise<SettlementResult> {
  const parsed = receptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_record_reception", {
    p_chantier_id: parsed.data.chantierId,
    p_received_on: parsed.data.receivedOn,
    p_reserves: parsed.data.reserves?.trim() || undefined,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  return { ok: true, numero: null };
}

// ---------------------------------------------------------------------------
// Facture libre et avoir (lot 111 C2a, ADR 0482)
// ---------------------------------------------------------------------------

const freeLineSchema = z.object({
  designation: z.string().trim().min(1).max(200),
  quantityMilli: z.number().int().min(1).max(100_000_000),
  unit: z.enum(QUOTE_UNITS),
  unitLabel: z.string().trim().max(20).optional(),
  unitPriceHtCents: z.number().int().min(0).max(100_000_000),
  vatRateBp: z.number().int(),
});

const freeInvoiceSchema = z.object({
  id: z.uuid(),
  clientId: z.uuid(),
  title: z.string().trim().min(1).max(200),
  lines: z.array(freeLineSchema).min(1).max(100),
  dueOn: z.iso.date().nullable(),
  paid: z
    .object({
      method: z.enum(SETTLEMENT_METHODS),
      receivedOn: z.iso.date(),
      reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH).optional(),
    })
    .nullable(),
});

/** Erreur lisible renvoyée par la base (contrôles des fonctions), sinon message générique. */
const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function issueFreeInvoice(
  input: z.input<typeof freeInvoiceSchema>,
): Promise<SettlementResult> {
  const parsed = freeInvoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { id, clientId, title, lines, dueOn, paid } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_issue_free_invoice", {
    p_id: id,
    p_client_id: clientId,
    p_title: title,
    p_lines: lines,
    p_due_on: dueOn ?? undefined,
    p_paid: paid ?? undefined,
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(PATH);
  return { ok: true, numero: (data as { numero?: string } | null)?.numero ?? null };
}

const creditNoteSchema = z.object({
  id: z.uuid(),
  invoiceId: z.uuid(),
  amountCents: z.number().int().positive().nullable(),
  reason: z.string().trim().min(1).max(300),
});

export async function issueCreditNote(
  input: z.input<typeof creditNoteSchema>,
): Promise<SettlementResult> {
  const parsed = creditNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_issue_credit_note", {
    p_id: parsed.data.id,
    p_invoice_id: parsed.data.invoiceId,
    // null : tout ce qui reste de la facture (calculé en base).
    p_amount_cents: parsed.data.amountCents as number,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(PATH);
  return { ok: true, numero: (data as { numero?: string } | null)?.numero ?? null };
}

const situationSchema = z.object({
  id: z.uuid(),
  chantierId: z.uuid(),
  progress: z.record(z.string().max(200), z.number().int().min(0).max(100)),
  dueOn: z.iso.date(),
});

/** Facture de situation (lot 111 C2b, ADR 0483) : la base recalcule les montants et numérote. */
export async function issueSituation(
  input: z.input<typeof situationSchema>,
): Promise<SettlementResult & { invoiceId?: string }> {
  const parsed = situationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_issue_situation", {
    p_id: parsed.data.id,
    p_chantier_id: parsed.data.chantierId,
    p_progress: parsed.data.progress,
    p_due_on: parsed.data.dueOn,
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(PATH);
  revalidatePath(`/pro/chantiers/${parsed.data.chantierId}`);
  const result = data as { numero?: string; invoice_id?: string } | null;
  return { ok: true, numero: result?.numero ?? null, invoiceId: result?.invoice_id };
}

const settleInvoiceSchema = z.object({
  invoiceId: z.uuid(),
  method: z.enum(SETTLEMENT_METHODS),
  receivedOn: z.iso.date(),
  reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH).optional(),
});

/** Règlement reçu pour une facture libre à régler. */
export async function settleInvoice(
  input: z.input<typeof settleInvoiceSchema>,
): Promise<SettlementResult> {
  const parsed = settleInvoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_settle_invoice", {
    p_invoice_id: parsed.data.invoiceId,
    p_method: parsed.data.method,
    p_received_on: parsed.data.receivedOn,
    p_reference: parsed.data.reference?.trim() || undefined,
  });
  if (error) return { ok: false, error: rpcError(error) };
  revalidatePath(PATH);
  return { ok: true, numero: null };
}

/**
 * Virement annoncé par le client (lot 113, ADR 0491) : « Je l'ai reçu » note le règlement par
 * virement (situation : facture marquée payée), « Pas encore » le remet à encaisser.
 */
export async function answerTransfer(
  noticeId: string,
  received: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(noticeId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = received
    ? await supabase.rpc("artisan_confirm_transfer", { p_notice_id: noticeId })
    : await supabase.rpc("artisan_dismiss_transfer", { p_notice_id: noticeId });
  if (error) {
    return {
      ok: false,
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  revalidatePath(PATH);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Retenues de garantie (lot 114, F-299, ADR 0492)
// ---------------------------------------------------------------------------

type RetentionResult = { ok: true } | { ok: false; error: string };

const retentionError = (error: { code?: string; message: string }): RetentionResult => ({
  ok: false,
  error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
});

/**
 * « Réclamer » : la retenue libérable devient due ; le client reçoit le lien pour payer, puis les
 * relances. Une seconde touche ne renvoie rien.
 */
export async function claimRetention(chantierId: string): Promise<RetentionResult> {
  if (!z.uuid().safeParse(chantierId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_claim_retention", { p_chantier_id: chantierId });
  if (error) return retentionError(error);
  revalidatePath(PATH);
  return { ok: true };
}

/** « Réserve levée » : le client est prévenu, la retenue redevient réclamable. */
export async function liftRetentionReserve(chantierId: string): Promise<RetentionResult> {
  if (!z.uuid().safeParse(chantierId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_lift_retention_reserve", {
    p_chantier_id: chantierId,
  });
  if (error) return retentionError(error);
  revalidatePath(PATH);
  return { ok: true };
}

/** Date de réception saisie (chantier sans PV signé) : la retenue est libérable un an après. */
export async function setRetentionReception(
  chantierId: string,
  receivedOn: string,
): Promise<RetentionResult> {
  if (!z.uuid().safeParse(chantierId).success || !z.iso.date().safeParse(receivedOn).success)
    return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_set_retention_reception", {
    p_chantier_id: chantierId,
    p_received_on: receivedOn,
  });
  if (error) return retentionError(error);
  revalidatePath(PATH);
  return { ok: true };
}
