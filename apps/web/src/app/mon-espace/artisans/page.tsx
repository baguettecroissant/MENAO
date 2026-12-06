import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadArtisansView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientSpace.artisans.title} — MENAO` };

/** « Mes artisans » (F-237) : les artisans des chantiers du particulier. Affiché par le navigateur (ADR 0417). */
export default async function ClientArtisansPage() {
  const session = await clientPageSession("/mon-espace/artisans");
  return (
    <Seed queryKey={clientKey("artisans")} seed={loadArtisansView(session)} family={CLIENT_KEY} />
  );
}
