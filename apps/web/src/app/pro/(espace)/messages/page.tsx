import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { conversationsKey, fetchConversations } from "@/lib/artisan/conversations-data";
import { requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const t = fr.messages;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Messages de l'artisan (F-40) : une conversation par chantier, la plus récente en premier ;
 * en grand écran, la conversation s'ouvre à côté (ADR 0249). L'écran est affiché par le
 * navigateur (ADR 0408, 0414) ; le serveur envoie la liste au cache.
 */
export default async function ProMessagesPage() {
  const { supabase, artisanId } = await requireProSpace();
  return <Seed queryKey={conversationsKey(artisanId)} seed={fetchConversations(supabase)} />;
}
