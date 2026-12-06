import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadLogementView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.clientSpace.logement.title} — MENAO` };

/** « Mon logement » (F-237) : décrit une fois, repris dans chaque demande. Affiché par le navigateur (ADR 0417). */
export default async function ClientLogementPage() {
  const session = await clientPageSession("/mon-espace/logement");
  return (
    <Seed queryKey={clientKey("logement")} seed={loadLogementView(session)} family={CLIENT_KEY} />
  );
}
