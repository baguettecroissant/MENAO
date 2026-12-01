import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { conversationsKey, fetchConversations } from "@/lib/artisan/conversations-data";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadConversationView } from "@/lib/artisan/fiche-views";
import { requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.messages.title} — MENAO` };

/**
 * Conversation de l'artisan avec le client d'un chantier (F-40) ; en grand écran, la liste des
 * conversations reste à gauche (ADR 0249). Affichée par le navigateur (`ConversationScreen`,
 * ADR 0415) : la page vérifie l'accès et envoie la conversation et la liste au cache.
 */
export default async function ProConversationPage({ params }: PageProps<"/pro/messages/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireProSpace();
  return (
    <>
      <Seed queryKey={ficheKey("conversation", id)} seed={loadConversationView(supabase, id)} />
      <Seed queryKey={conversationsKey(artisanId)} seed={fetchConversations(supabase)} />
    </>
  );
}
