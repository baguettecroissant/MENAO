import "server-only";
import { notificationContent, type NotificationType } from "@menao/emails/content";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type CenterItem = {
  id: string;
  title: string;
  preview: string;
  /** Page concernée (chemin relatif), comme le bouton de l'e-mail. */
  href: string;
  createdAt: string;
  unread: boolean;
  /** Type de notification : seules celles d'un même type et d'une même page sont groupées. */
  kind: string;
};

/** Notifications affichées par page : 20 à l'ouverture, puis 20 de plus à chaque demande. */
export const NOTIFICATIONS_PAGE = 20;

/** Dernière notification affichée : la page suivante commence juste après (ADR 0441). */
export type NotificationCursor = { before: string; beforeId: string };

export type NotificationPage = { items: CenterItem[]; next: NotificationCursor | null };

/**
 * Notifications de l'utilisateur (F-41), avec les mêmes textes que les e-mails (packages/emails) :
 * objet, aperçu et lien vers la page concernée. Par pages (ADR 0441) : une de plus est lue pour
 * savoir s'il en reste.
 */
export async function loadNotifications(
  supabase: Client,
  cursor: NotificationCursor | null = null,
): Promise<NotificationPage> {
  const { data, error } = await supabase.rpc("my_notifications", {
    p_limit: NOTIFICATIONS_PAGE + 1,
    ...(cursor ? { p_before: cursor.before, p_before_id: cursor.beforeId } : {}),
  });
  // Page suivante en échec : erreur affichée par la liste, plutôt qu'une fin de liste trompeuse.
  if (error && cursor) throw new Error("notifications_page");
  const rows = data ?? [];
  const items = rows.slice(0, NOTIFICATIONS_PAGE).map((n) => {
    const content = notificationContent(
      n.type as NotificationType,
      (n.data ?? {}) as Record<string, unknown>,
      { siteUrl: "", firstName: null },
    );
    return {
      id: n.notification_id,
      title: content.subject,
      preview: content.preview,
      href: content.cta.url || "/",
      createdAt: n.created_at,
      unread: n.read_at === null,
      kind: n.type,
    };
  });
  const last = items.at(-1);
  return {
    items,
    next:
      rows.length > NOTIFICATIONS_PAGE && last
        ? { before: last.createdAt, beforeId: last.id }
        : null,
  };
}
