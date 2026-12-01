import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadDocumentsView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientDocuments.title} — MENAO` };

/**
 * « Mes documents » : devis, factures et PV de réception de tous les chantiers du client.
 * Affichés par le navigateur (`DocumentsScreen`, ADR 0417).
 */
export default async function ClientDocumentsPage() {
  const session = await clientPageSession("/mon-espace/documents");
  return (
    <Seed queryKey={clientKey("documents")} seed={loadDocumentsView(session)} family={CLIENT_KEY} />
  );
}
