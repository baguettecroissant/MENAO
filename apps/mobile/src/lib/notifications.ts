import {
  WEB_ONLY_NOTIFICATIONS,
  emailPreferences,
  recapPreferences,
  type EmailPreferences,
  type RecapPreferences,
} from "@menao/core";
import { notificationContent, type NotificationType } from "@menao/emails/content";
import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

export type NotificationItem = {
  id: string;
  /** Type de la notification : choisit l'icône de la ligne (refonte « Nette », lot 13). */
  type: string;
  title: string;
  preview: string;
  /** Page concernée sur le site (chemin relatif), comme le bouton de l'e-mail. */
  link: string;
  createdAt: string;
  unread: boolean;
  /** Données de la notification (moment « paiement reçu », lot 101). */
  data: Record<string, unknown>;
};

/** Notifications chargées à la fois (ADR 0441) : la suite s'affiche à la demande. */
export const NOTIFICATIONS_PAGE = 20;

/** Repère de la page suivante : date et identifiant de la dernière notification reçue. */
export type NotificationCursor = { before: string; beforeId: string };

export type NotificationPage = { items: NotificationItem[]; next: NotificationCursor | null };

/**
 * Centre de notifications (F-41), avec les mêmes textes que les e-mails (`@menao/emails`) :
 * objet, aperçu et lien vers la page concernée. Par pages de 20, comme le site (ADR 0441) :
 * sans repère, les plus récentes ; avec, celles d'avant. null si la base ne répond pas.
 */
export async function loadNotifications(
  cursor: NotificationCursor | null = null,
): Promise<NotificationPage | null> {
  const { data, error } = await supabase.rpc("my_notifications", {
    p_limit: NOTIFICATIONS_PAGE + 1,
    ...(cursor ? { p_before: cursor.before, p_before_id: cursor.beforeId } : {}),
  });
  if (error) return null;
  const rows = (data ?? []).slice(0, NOTIFICATIONS_PAGE);
  const last = rows.at(-1);
  // Paiement de l'abonnement : jamais dans l'application (règle 10). Le repère suit la dernière
  // ligne reçue, même masquée, pour ne rien sauter.
  const items = rows
    .filter((n) => !WEB_ONLY_NOTIFICATIONS.includes(n.type))
    .map((n) => {
      const content = notificationContent(
        n.type as NotificationType,
        (n.data ?? {}) as Record<string, unknown>,
        { siteUrl: "", firstName: null },
      );
      return {
        id: n.notification_id,
        type: n.type,
        title: content.subject,
        preview: content.preview,
        link: content.cta.url || "/",
        createdAt: n.created_at,
        unread: n.read_at === null,
        data: (n.data ?? {}) as Record<string, unknown>,
      };
    });
  return {
    items,
    next:
      (data ?? []).length > NOTIFICATIONS_PAGE && last
        ? { before: last.created_at, beforeId: last.notification_id }
        : null,
  };
}

/** Centre affiché : toutes les notifications sont marquées lues (elles restent signalées à l'écran). */
export async function markNotificationsRead(): Promise<void> {
  await supabase.rpc("mark_notifications_read", {});
}

/** Préférences d'e-mail (F-41) : activité du chantier et rappels, désactivables. */
export async function loadEmailPreferences(userId: string): Promise<EmailPreferences> {
  const { data } = await supabase
    .from("profiles")
    .select("notification_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  return emailPreferences(data?.notification_preferences);
}

export async function saveEmailPreferences(prefs: EmailPreferences): Promise<string | null> {
  const { error } = await supabase.rpc("set_notification_preferences", {
    p_activite: prefs.activite,
    p_rappels: prefs.rappels,
  });
  return error ? fr.errors.generic : null;
}

/** Récapitulatifs du soir et du dimanche (F-234) : rien pour un compte qui n'en reçoit pas. */
export async function loadRecapPreferences(): Promise<RecapPreferences | null> {
  const { data } = await supabase.rpc("my_recap_preferences");
  return recapPreferences(data);
}

export async function saveRecapPreferences(prefs: RecapPreferences): Promise<string | null> {
  const { error } = await supabase.rpc("set_recap_preferences", {
    p_soir: prefs.soir,
    p_semaine: prefs.semaine,
    p_heure: prefs.heure,
  });
  return error ? fr.errors.generic : null;
}
