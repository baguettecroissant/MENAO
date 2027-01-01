"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { appointmentAgenda } from "@/lib/artisan/agenda";
import { requireTeamPermission } from "@/lib/artisan/space";
import { createClient } from "@/lib/supabase/server";

/**
 * Appel de la secrétaire marqué traité, ou remis à traiter, avec ses messages (F-276, ADR 0472).
 * Droits vérifiés par la base (patron et chef d'équipe). Vrai si c'est fait.
 */
export async function markSecretaryCall(id: string, done: boolean): Promise<boolean> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return false;
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_call_done", {
    p_id: parsed.data,
    p_done: done,
  });
  if (error) return false;
  revalidatePath("/pro/secretaire");
  revalidatePath(`/pro/secretaire/appels/${parsed.data}`);
  return true;
}

const uuid = z.uuid();
const refreshCall = (id: string) => {
  revalidatePath("/pro/secretaire");
  revalidatePath(`/pro/secretaire/appels/${id}`);
};

/** Créneaux libres à proposer pour un rendez-vous posé depuis un appel (F-424). */
export async function callSlots(): Promise<string[]> {
  await requireTeamPermission("secretary");
  return (await appointmentAgenda()).suggestions;
}

const bookingSchema = z.object({
  callId: uuid,
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  minutes: z.number().int().min(15).max(480),
  place: z.string().max(200),
});

/**
 * Rendez-vous posé par l'artisan depuis la fiche d'un appel, après avoir rappelé (F-424) : le même
 * créneau que ceux de la secrétaire, et l'appel est traité.
 */
export async function bookSecretaryCall(
  input: z.infer<typeof bookingSchema>,
): Promise<{ ok: true; at: string } | { ok: false; error: string }> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.pro.secretaryCalls.book.invalid };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("secretary_book_call", {
    p_call_id: parsed.data.callId,
    p_date: parsed.data.date,
    p_time: parsed.data.time,
    p_minutes: parsed.data.minutes,
    p_place: parsed.data.place.trim() || undefined,
  });
  if (error || !data) {
    return { ok: false, error: error?.code === "22023" ? error.message : fr.errors.generic };
  }
  refreshCall(parsed.data.callId);
  revalidatePath("/pro/agenda");
  return { ok: true, at: data };
}

/**
 * Client (et chantier) créés depuis un appel (F-424). Un chantier : l'appel est traité, même si la
 * base ne sait pas encore garder le lien.
 */
export async function attachSecretaryCall(
  id: string,
  clientId: string,
  chantierId?: string,
): Promise<void> {
  if (!uuid.safeParse(id).success || !uuid.safeParse(clientId).success) return;
  if (chantierId !== undefined && !uuid.safeParse(chantierId).success) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_attach_call", {
    p_call_id: id,
    p_client_id: clientId,
    p_chantier_id: chantierId,
  });
  if (error && chantierId) await supabase.rpc("secretary_call_done", { p_id: id, p_done: true });
  refreshCall(id);
}

/**
 * « Retirer » : la secrétaire a mis au carnet quelqu'un qui n'est pas un client (F-509). Sa fiche est
 * rangée, et ce numéro n'y revient pas tout seul. Renvoie l'erreur à afficher, ou null.
 */
export async function removeCallClient(id: string): Promise<string | null> {
  if (!uuid.safeParse(id).success) return fr.errors.generic;
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_remove_client", { p_call_id: id });
  // 22023 : refus expliqué par la base (un chantier est déjà ouvert).
  if (error) return error.code === "22023" ? error.message : fr.errors.generic;
  refreshCall(id);
  return null;
}
