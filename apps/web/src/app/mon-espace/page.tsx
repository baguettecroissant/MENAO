import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadHomeView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientSpace.nav.home} — MENAO` };

/**
 * « Mes chantiers » (F-12). Affiché par le navigateur (`HomeScreen`, ADR 0417) : la page vérifie
 * le compte et envoie la vue au cache.
 */
export default async function MySpacePage() {
  const session = await clientPageSession("/mon-espace");
  return <Seed queryKey={clientKey("accueil")} seed={loadHomeView(session)} family={CLIENT_KEY} />;
}
