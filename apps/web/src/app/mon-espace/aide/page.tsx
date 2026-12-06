import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadHelpView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientSpace.help.title} — MENAO` };

/** « Aide et support » (F-237) : questions fréquentes, assistant, équipe. Affiché par le navigateur (ADR 0417). */
export default async function ClientHelpPage() {
  await clientPageSession("/mon-espace/aide");
  return <Seed queryKey={clientKey("aide")} seed={loadHelpView()} family={CLIENT_KEY} />;
}
