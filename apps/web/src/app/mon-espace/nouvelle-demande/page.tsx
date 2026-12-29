import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { CLIENT_KEY, clientKey } from "@/lib/client/queries";
import { clientPageSession } from "@/lib/client/session";
import { loadNewRequestView } from "@/lib/client/views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.myChantiers.start} — MENAO`,
  robots: { index: false },
};

/**
 * « Démarrer un chantier » depuis l'espace client (F-05, ADR 0042). Affiché par le navigateur
 * (`NewRequestScreen`, ADR 0417) : la page vérifie le compte et envoie les métiers au cache.
 */
export default async function NewRequestPage() {
  const session = await clientPageSession("/mon-espace/nouvelle-demande");
  return (
    <Seed
      queryKey={clientKey("nouvelle-demande")}
      seed={loadNewRequestView(session)}
      family={CLIENT_KEY}
    />
  );
}
