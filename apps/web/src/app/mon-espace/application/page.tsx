import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadAppView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientSpace.app.title} — MENAO` };

/** « Application MENAO » (F-237) : le code à scanner et les liens des magasins. Affiché par le navigateur (ADR 0417). */
export default async function ClientAppPage() {
  await clientPageSession("/mon-espace/application");
  return <Seed queryKey={clientKey("application")} seed={loadAppView()} family={CLIENT_KEY} />;
}
