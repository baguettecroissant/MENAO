"use server";

import { MESSAGE_SEARCH_LIMIT } from "@menao/core";
import { conversationMessageSchema, messageReportSchema } from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { appointmentAgenda } from "@/lib/artisan/agenda";
import { text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";
import { loadConversation, type ConversationPage } from "./conversation";

/** Erreur de la base affichable telle quelle (règle métier, droit refusé), sinon générique. */
const rpcError = (error: { code?: string; message: string }): FormState => ({
  error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
});

function refresh(chantierId: string) {
  revalidatePath(`/mon-espace/messages/${chantierId}`);
  revalidatePath(`/pro/messages/${chantierId}`);
  // Carte « Messagerie avec … » de la vue du chantier côté artisan.
  revalidatePath(`/pro/chantiers/${chantierId}`);
}

/**
 * F-40 : message texte dans la conversation du chantier (send_message : droits, limites). Appelé
 * directement par la barre d'écriture (F-330) : le message est déjà affiché, en cours d'envoi.
 */
export async function postMessage(
  chantierId: string,
  body: string,
): Promise<{ ok: true } | { error: string }> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const parsed = conversationMessageSchema.safeParse({ body });
  if (!parsed.success) {
    return { error: z.flattenError(parsed.error).fieldErrors.body?.[0] ?? fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_message", {
    p_chantier_id: chantierId,
    p_body: parsed.data.body,
  });
  if (error) return { error: rpcError(error).error ?? fr.errors.generic };
  refresh(chantierId);
  return { ok: true };
}

/** Page précédente de la conversation (F-330) : messages envoyés avant `before`. */
export async function loadOlderMessages(
  chantierId: string,
  before: string,
): Promise<ConversationPage | null> {
  if (
    !z.uuid().safeParse(chantierId).success ||
    !z.iso.datetime({ offset: true }).safeParse(before).success
  ) {
    return null;
  }
  const supabase = await createClient();
  return loadConversation(supabase, chantierId, before);
}

/** Conversation affichée : messages de l'autre partie lus, e-mail en attente annulé. */
export async function markConversationRead(chantierId: string): Promise<void> {
  if (!z.uuid().safeParse(chantierId).success) return;
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_chantier_id: chantierId });
}

/** F-40 : signalement d'un message à l'équipe (ticket « message »). */
export async function reportMessage(
  messageId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(messageId).success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "" };
  const parsed = messageReportSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_message", {
    p_message_id: messageId,
    p_reason: parsed.data.reason,
  });
  if (error) return { ...rpcError(error), values };
  return { success: fr.messages.reportSent };
}

type Result = { ok: true } | { error: string };
const failed = (error: { code?: string; message: string }): Result => ({
  error: rpcError(error).error ?? fr.errors.generic,
});

/** F-344 : bloquer l'autre partie du chantier, ou la débloquer (set_conversation_block). */
export async function setConversationBlock(chantierId: string, blocked: boolean): Promise<Result> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_conversation_block", {
    p_chantier_id: chantierId,
    p_blocked: blocked,
  });
  if (error) return failed(error);
  refresh(chantierId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Messagerie riche (F-331, ADR 0514)
// ---------------------------------------------------------------------------

/** Note interne : vue par l'entreprise seulement (send_internal_note). */
export async function postInternalNote(chantierId: string, body: string): Promise<Result> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const parsed = conversationMessageSchema.safeParse({ body });
  if (!parsed.success) {
    return { error: z.flattenError(parsed.error).fieldErrors.body?.[0] ?? fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_internal_note", {
    p_chantier_id: chantierId,
    p_body: parsed.data.body,
  });
  if (error) return failed(error);
  refresh(chantierId);
  return { ok: true };
}

/** Demande de photos dans le fil : le client y répond d'un toucher. */
export async function requestPhotos(chantierId: string, body: string): Promise<Result> {
  const text = body.trim();
  if (!z.uuid().safeParse(chantierId).success || text.length < 1 || text.length > 500) {
    return { error: fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_photos_in_conversation", {
    p_chantier_id: chantierId,
    p_body: text,
  });
  if (error) return failed(error);
  refresh(chantierId);
  return { ok: true };
}

/** Créneaux libres de l'agenda pour une visite de ce chantier (4 au plus). */
export async function conversationSlotSuggestions(chantierId: string): Promise<string[]> {
  if (!z.uuid().safeParse(chantierId).success) return [];
  try {
    const agenda = await appointmentAgenda({ excludeChantierId: chantierId });
    return agenda.suggestions.slice(0, 4);
  } catch {
    return [];
  }
}

/** Créneaux proposés (1 à 3) : le client en choisit un, la visite entre dans l'agenda. */
export async function proposeSlots(chantierId: string, slots: string[]): Promise<Result> {
  const iso = z
    .array(z.iso.datetime({ offset: true }))
    .min(1)
    .max(3);
  if (!z.uuid().safeParse(chantierId).success || !iso.safeParse(slots).success) {
    return { error: fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_conversation_slots", {
    p_chantier_id: chantierId,
    p_slots: slots,
  });
  if (error) return failed(error);
  refresh(chantierId);
  revalidatePath("/pro/agenda");
  return { ok: true };
}

/** Le client choisit l'un des créneaux proposés. */
export async function chooseSlot(
  chantierId: string,
  messageId: string,
  slot: string,
): Promise<Result> {
  if (
    !z.uuid().safeParse(chantierId).success ||
    !z.uuid().safeParse(messageId).success ||
    !z.iso.datetime({ offset: true }).safeParse(slot).success
  ) {
    return { error: fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("choose_conversation_slot", {
    p_message_id: messageId,
    p_slot: slot,
  });
  if (error) return failed(error);
  refresh(chantierId);
  revalidatePath("/mon-espace");
  return { ok: true };
}

/** Réponses toutes faites de l'entreprise (le patron seul les enregistre). */
export async function saveMessageTemplates(
  templates: { title: string; body: string }[],
): Promise<Result> {
  const schema = z
    .array(
      z.object({
        title: z.string().trim().min(1).max(60),
        body: z.string().trim().min(1).max(1000),
      }),
    )
    .max(20);
  const parsed = schema.safeParse(templates);
  if (!parsed.success) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_message_templates", { p_templates: parsed.data });
  if (error) return failed(error);
  return { ok: true };
}

export type MessageSearchHit = {
  id: string;
  chantierId: string;
  title: string;
  otherName: string;
  note: boolean;
  body: string;
  mine: boolean;
  at: string;
};

/** `more` : d'autres messages, plus anciens, contiennent aussi ces mots (F-491). */
export type MessageSearch = { hits: MessageSearchHit[]; more: boolean };

/**
 * Recherche dans les messages et, pour l'entreprise, les notes internes (2 caractères au moins).
 * Null : la recherche a échoué, ce n'est pas « aucun résultat ».
 */
export async function searchMessages(query: string): Promise<MessageSearch | null> {
  const q = query.trim();
  if (q.length < 2 || q.length > 100) return { hits: [], more: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_my_messages", {
    p_query: q,
    p_limit: MESSAGE_SEARCH_LIMIT + 1,
  });
  if (error) return null;
  const hits = (data ?? []).slice(0, MESSAGE_SEARCH_LIMIT).map((r) => ({
    id: r.message_id,
    chantierId: r.chantier_id,
    title: r.title,
    otherName: r.other_name,
    note: r.kind === "note",
    body: r.body,
    mine: r.mine,
    at: r.created_at,
  }));
  return { hits, more: (data ?? []).length > MESSAGE_SEARCH_LIMIT };
}
