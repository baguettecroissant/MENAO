import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadConversationView, loadMessagesView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.messages.title} — MENAO` };

/**
 * Conversation du client avec l'artisan de son chantier (F-40). Affichée par le navigateur
 * (`ConversationScreen`, ADR 0417) : la page envoie la conversation et la liste au cache.
 */
export default async function ClientConversationPage({
  params,
}: PageProps<"/mon-espace/messages/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const session = await clientPageSession(`/mon-espace/messages/${id}`);
  return (
    <>
      <Seed
        queryKey={clientKey("conversation", id)}
        seed={loadConversationView(session, id)}
        family={CLIENT_KEY}
      />
      <Seed queryKey={clientKey("messages")} seed={loadMessagesView(session)} />
    </>
  );
}
