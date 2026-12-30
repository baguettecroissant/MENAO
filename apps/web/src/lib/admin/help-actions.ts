"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { requireAct } from "./guard";

/** « À appeler » (F-338, ADR 0521) : les règles sont en base (team_help_action). */
const targetSchema = z.union([
  z.object({ request: z.uuid() }),
  z.object({ artisan: z.uuid() }),
  z.object({ ticket: z.uuid() }),
]);
export type CallTarget = z.infer<typeof targetSchema>;

const actionSchema = z.enum([
  "prendre",
  "reprendre",
  "rendre",
  "visio",
  "lien",
  "video",
  "regle",
  "pas_de_reponse",
  "plus_tard",
]);
export type CallAction = z.infer<typeof actionSchema>;

export async function actOnCall(
  action: CallAction,
  target: CallTarget,
  at?: string,
): Promise<{ error?: string }> {
  const kind = actionSchema.safeParse(action);
  const who = targetSchema.safeParse(target);
  if (!kind.success || !who.success) return { error: fr.errors.generic };
  const { supabase } = await requireAct("artisans");
  const { error } = await supabase.rpc("team_help_action", {
    p_action: kind.data,
    ...("request" in who.data ? { p_request: who.data.request } : {}),
    ...("artisan" in who.data ? { p_artisan: who.data.artisan } : {}),
    ...("ticket" in who.data ? { p_ticket: who.data.ticket } : {}),
    ...(at ? { p_at: at } : {}),
  });
  revalidatePath("/admin/appels");
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  return {};
}

/** Note de l'équipe sur l'artisan (help_notes) ou sur une demande sans compte (ticket_notes). */
export async function addCallNote(
  target: { artisan: string } | { ticket: string },
  body: string,
): Promise<{ error?: string }> {
  const who = z
    .union([z.object({ artisan: z.uuid() }), z.object({ ticket: z.uuid() })])
    .safeParse(target);
  const note = body.trim();
  if (!who.success) return { error: fr.errors.generic };
  if (!note) return { error: fr.admin.calls.sheet.noteRequired };
  if (note.length > 1000) return { error: fr.errors.generic };
  const { supabase } = await requireAct("artisans");
  const { error } =
    "artisan" in who.data
      ? await supabase.from("help_notes").insert({ artisan_id: who.data.artisan, body: note })
      : await supabase.from("ticket_notes").insert({ ticket_id: who.data.ticket, body: note });
  revalidatePath("/admin/appels");
  return error ? { error: fr.errors.generic } : {};
}

/** Réglages : lien de la visio et jours avant « bloqué ». */
export async function saveHelpSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = fr.admin.calls.settings;
  const values = {
    meet_url: (text(formData, "meet_url") ?? "").trim(),
    stalled_days: text(formData, "stalled_days") ?? "",
  };
  const days = Number(values.stalled_days);
  const fieldErrors: Record<string, string[]> = {};
  if (values.meet_url && !/^https:\/\/meet\.google\.com\/[a-z0-9-]{3,40}$/.test(values.meet_url)) {
    fieldErrors.meet_url = [t.meetInvalid];
  }
  if (!Number.isInteger(days) || days < 1 || days > 30) {
    fieldErrors.stalled_days = [t.stalledInvalid];
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };
  const { supabase } = await requireAct("reglages");
  const { error } = await supabase.rpc("admin_save_help_settings", {
    p_meet_url: values.meet_url,
    p_stalled_days: days,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  revalidatePath("/admin/reglages");
  return { success: t.saved, values };
}
