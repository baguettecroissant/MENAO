"use server";

import { RECAP_HOURS } from "@menao/core";
import { revalidatePath } from "next/cache";
import { fr } from "@/i18n/fr";
import { checkbox, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";
import { loadNotifications, type NotificationCursor, type NotificationPage } from "./center";

/** Centre de notifications affiché (F-41) : toutes les notifications sont marquées lues. */
export async function markAllNotificationsRead(): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read", {});
}

/** Page suivante du centre de notifications (ADR 0441) : les plus anciennes après le curseur. */
export async function loadOlderNotifications(
  cursor: NotificationCursor,
): Promise<NotificationPage> {
  if (!cursor || typeof cursor.before !== "string" || typeof cursor.beforeId !== "string") {
    return { items: [], next: null };
  }
  if (Number.isNaN(Date.parse(cursor.before))) return { items: [], next: null };
  return loadNotifications(await createClient(), cursor);
}

/**
 * F-41 : préférences d'e-mail (activité du chantier, rappels) ; avec le lot 107, les actualités
 * de MENAO dans le même formulaire (un seul « Enregistrer »), quand le champ est présent.
 */
export async function saveNotificationPreferences(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_notification_preferences", {
    p_activite: checkbox(formData, "activite"),
    p_rappels: checkbox(formData, "rappels"),
  });
  if (error) return { error: fr.errors.generic };
  if (formData.has("withMarketing")) {
    const { data: auth } = await supabase.auth.getClaims();
    if (!auth) return { error: fr.errors.generic };
    const { error: optInError } = await supabase
      .from("profiles")
      .update({ marketing_opt_in: checkbox(formData, "marketingOptIn") })
      .eq("user_id", auth.claims.sub);
    if (optInError) return { error: fr.errors.generic };
    revalidatePath("/compte");
  }
  revalidatePath("/notifications");
  return { success: fr.notificationCenter.saved };
}

/** F-234 : récapitulatifs du soir et du dimanche (patron, chef d'équipe), heure d'envoi. */
export async function saveRecapPreferences(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const hour = Number(formData.get("heure"));
  if (!(RECAP_HOURS as readonly number[]).includes(hour)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_recap_preferences", {
    p_soir: checkbox(formData, "soir"),
    p_semaine: checkbox(formData, "semaine"),
    p_heure: hour,
  });
  if (error) return { error: fr.errors.generic };
  revalidatePath("/notifications");
  return { success: fr.notificationCenter.recapSaved };
}
