"use server";

import {
  appointmentInputError,
  cancelReport,
  chantierStartInputError,
  proposedSlotsError,
} from "@menao/core";
import {
  appointmentNotesSchema,
  appointmentSchema,
  cancelChantierSchema,
  chantierMessageSchema,
  chantierStartSchema,
  liftMessageSchema,
  expertiseSchema,
  messages,
  requestReportSchema,
} from "@menao/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { requireArtisan } from "./requests";

const t = fr.pro.appointment;
const tf = fr.pro.followUp;

/** Erreur de la base affichable telle quelle (règle métier), sinon message générique. */
const rpcError = (error: { code?: string; message: string }): FormState => ({
  error: error.code === "22023" ? error.message : fr.errors.generic,
});

/**
 * Date et heure saisies : format (Zod), puis à venir et au plus 180 jours (@menao/core). Les
 * valeurs saisies sont renvoyées avec les erreurs : React vide le formulaire après l'envoi.
 */
function readAppointment(
  formData: FormData,
):
  | { ok: true; date: string; time: string; values: Record<string, string> }
  | { ok: false; state: FormState } {
  const values = { date: text(formData, "date") ?? "", time: text(formData, "time") ?? "" };
  const parsed = appointmentSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, state: { fieldErrors: z.flattenError(parsed.error).fieldErrors, values } };
  }
  const issue = appointmentInputError(parsed.data.date, parsed.data.time, new Date());
  if (issue) {
    const message = issue === "invalide" ? messages.appointmentDate : t.errors[issue];
    return { ok: false, state: { fieldErrors: { date: [message] }, values } };
  }
  return { ok: true, ...parsed.data, values };
}

/** F-17 « Fixer un rendez-vous » : crée le chantier puis ouvre la vue du rendez-vous. */
export async function fixAppointment(
  requestId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(requestId).success) return { error: fr.errors.generic };
  const input = readAppointment(formData);
  if (!input.ok) return input.state;
  const { supabase } = await requireArtisan();
  const { data: chantierId, error } = await supabase.rpc("artisan_fix_appointment", {
    p_request_id: requestId,
    p_date: input.date,
    p_time: input.time,
  });
  if (error || !chantierId) {
    return { ...(error ? rpcError(error) : { error: fr.errors.generic }), values: input.values };
  }
  revalidatePath("/pro", "layout");
  redirect(`/pro/chantiers/${chantierId}` as AnyRoute);
}

/**
 * Accepter en un toucher (ADR 0222) : 2 ou 3 créneaux proposés au client, qui en choisit un.
 * La demande reste ouverte jusqu'au dernier créneau ; plus de relance à l'artisan.
 */
export async function proposeSlots(
  requestId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(requestId).success) return { error: fr.errors.generic };
  const slots = formData
    .getAll("slot")
    .filter((v): v is string => typeof v === "string")
    .map((v) => new Date(v))
    .filter((d) => !Number.isNaN(d.getTime()));
  const invalid = proposedSlotsError(slots, new Date());
  if (invalid) return { error: t.proposeErrors[invalid] };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_propose_slots", {
    p_request_id: requestId,
    p_slots: slots.map((d) => d.toISOString()),
  });
  if (error) return rpcError(error);
  revalidatePath("/pro", "layout");
  return { success: t.proposeSent };
}

export async function rescheduleAppointment(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const input = readAppointment(formData);
  if (!input.ok) return input.state;
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_reschedule_appointment", {
    p_chantier_id: chantierId,
    p_date: input.date,
    p_time: input.time,
  });
  if (error) return { ...rpcError(error), values: input.values };
  revalidatePath("/pro", "layout");
  return { success: t.rescheduled };
}

/** F-18 « Annuler le chantier » : la demande est annulée, le particulier retrouve une place. */
export async function cancelChantier(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const values = { cause: text(formData, "cause") ?? "", reason: text(formData, "reason") ?? "" };
  const parsed = cancelChantierSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase } = await requireArtisan();
  // Signalement (ADR 0145) : pour l'équipe seulement ; il annule la prime d'un partenaire en attente.
  const report = cancelReport(parsed.data.cause);
  const { error } = await supabase.rpc("artisan_cancel_chantier", {
    p_chantier_id: chantierId,
    p_reason: parsed.data.reason,
    ...(report ? { p_report: report } : {}),
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath("/pro", "layout");
  return { success: t.cancelTitle };
}

/**
 * « Annuler la visite » (F-270, ADR 0466) : visite encore à venir alors que le devis est déjà
 * envoyé ; elle reste dans l'agenda tant que l'artisan ne l'annule pas. Le client est prévenu.
 */
export async function cancelVisit(chantierId: string): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_cancel_visit", { p_chantier_id: chantierId });
  if (error) return rpcError(error);
  revalidatePath("/pro", "layout");
  return { success: t.visitCancelled };
}

/** F-18 « Ajouter des notes » : notes privées de l'artisan. */
export async function saveAppointmentNotes(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const values = { notes: text(formData, "notes") ?? "" };
  const parsed = appointmentNotesSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_save_appointment_notes", {
    p_chantier_id: chantierId,
    p_notes: parsed.data.notes,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath(`/pro/chantiers/${chantierId}`);
  return { success: t.notesSaved };
}

/** « Ce chantier a besoin d'une expertise » : ticket pour l'équipe MENAO. */
export async function reportExpertise(
  requestId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(requestId).success) return { error: fr.errors.generic };
  const values = { trade: text(formData, "trade") ?? "", message: text(formData, "message") ?? "" };
  const parsed = expertiseSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_report_expertise", {
    p_request_id: requestId,
    p_trade_code: parsed.data.trade,
    p_message: parsed.data.message,
  });
  if (error) return { ...rpcError(error), values };
  return { success: fr.pro.expertise.sent };
}

/** « Je pense que ce n'est pas un vrai particulier » (ADR 0157) : ticket pour l'équipe. */
/**
 * Signalement d'une demande (lot 117, ADR 0501) : motif et précision ; la base vérifie la règle
 * « injoignable » (3 essais depuis MENAO sur 48 heures) et ouvre le ticket de l'équipe.
 */
export async function reportRequest(
  requestId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(requestId).success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "", detail: text(formData, "detail") ?? "" };
  const parsed = requestReportSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: { reason: [fr.pro.requestReport.reasonRequired] }, values };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_report_request", {
    p_request_id: requestId,
    p_reason: parsed.data.reason,
    ...(parsed.data.detail ? { p_detail: parsed.data.detail } : {}),
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath("/pro", "layout");
  return { success: fr.pro.requestReport.sent };
}

/** Appel lancé depuis MENAO (lot 117) : essai de contact tracé, sans bloquer l'appel. */
export async function logRequestCall(requestId: string): Promise<void> {
  if (!z.uuid().safeParse(requestId).success) return;
  const { supabase } = await requireArtisan();
  await supabase.rpc("artisan_log_call", { p_request_id: requestId });
}

/** Date et heure de démarrage saisies : format (Zod), puis à venir et au plus un an (@menao/core). */
async function saveChantierStart(chantierId: string, formData: FormData): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const values = { date: text(formData, "date") ?? "", time: text(formData, "time") ?? "" };
  const parsed = chantierStartSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const issue = chantierStartInputError(parsed.data.date, parsed.data.time, new Date());
  if (issue) {
    const message = issue === "invalide" ? messages.chantierStartDate : tf.errors[issue];
    return { fieldErrors: { date: [message] }, values };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_confirm_start", {
    p_chantier_id: chantierId,
    p_date: parsed.data.date,
    p_time: parsed.data.time,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath("/pro", "layout");
  return { success: tf.saved };
}

/**
 * F-22 « Confirmez la date de démarrage » (après l'acompte, le chantier passe « planifié ») : la
 * fiche affiche ensuite la confirmation. Le client est notifié par la base.
 */
export async function confirmChantierStart(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const state = await saveChantierStart(chantierId, formData);
  if (!state.success) return state;
  redirect(`/pro/chantiers/${chantierId}?demarrage=confirme` as AnyRoute);
}

/** Modification de la date de démarrage tant que les travaux n'ont pas commencé (client prévenu). */
export async function editChantierStart(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return saveChantierStart(chantierId, formData);
}

/** F-22 « Ajouter un message » au journal du chantier, visible par le client. */
export async function addChantierMessage(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const values = { message: text(formData, "message") ?? "" };
  const parsed = chantierMessageSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_add_chantier_message", {
    p_chantier_id: chantierId,
    p_message: parsed.data.message,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath(`/pro/chantiers/${chantierId}`);
  return { success: tf.messageSent };
}

/** F-22 « Déclarer le chantier terminé » : le client est invité à réceptionner les travaux. */
export async function declareChantierFinished(chantierId: string): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_declare_finished", { p_chantier_id: chantierId });
  if (error) return rpcError(error);
  revalidatePath("/pro", "layout");
  return { success: tf.finished };
}

/** F-26 « Signaler la levée des réserves » : le client est invité à confirmer la levée. */
export async function signalReservesLifted(
  chantierId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(chantierId).success) return { error: fr.errors.generic };
  const values = { message: text(formData, "message") ?? "" };
  const parsed = liftMessageSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_signal_reserves_lifted", {
    p_chantier_id: chantierId,
    p_message: parsed.data.message,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath(`/pro/chantiers/${chantierId}`);
  return { success: tf.liftSent };
}
