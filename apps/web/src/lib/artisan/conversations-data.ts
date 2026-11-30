/**
 * Conversations de l'artisan (F-40) en mode appli (ADR 0408) : même lecture au serveur (premier
 * affichage) et dans le navigateur (cache, nouveaux messages en direct). Droits du compte (RLS).
 */
import type { Database } from "@menao/db";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

export type ConversationRow =
  Database["public"]["Functions"]["my_conversations"]["Returns"][number];

export type ConversationsData = {
  rows: ConversationRow[];
  /** Photo de chaque interlocuteur (chemin → adresse publique du compartiment « avatars »). */
  avatarUrls: Record<string, string>;
};

export const conversationsKey = (artisanId: string) =>
  [...PRO_KEY, "conversations", artisanId] as const;

export async function fetchConversations(supabase: AgendaClient): Promise<ConversationsData> {
  const { data } = await supabase.rpc("my_conversations");
  const rows = data ?? [];
  const avatarUrls: Record<string, string> = {};
  for (const r of rows) {
    if (r.other_avatar_path) {
      avatarUrls[r.other_avatar_path] = supabase.storage
        .from("avatars")
        .getPublicUrl(r.other_avatar_path).data.publicUrl;
    }
  }
  return { rows, avatarUrls };
}
