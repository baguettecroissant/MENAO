import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadMessagesView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.messages.title} — MENAO` };

/** Messages du client (F-40). Affichés par le navigateur (`MessagesScreen`, ADR 0417). */
export default async function ClientMessagesPage() {
  const session = await clientPageSession("/mon-espace/messages");
  return (
    <Seed queryKey={clientKey("messages")} seed={loadMessagesView(session)} family={CLIENT_KEY} />
  );
}
