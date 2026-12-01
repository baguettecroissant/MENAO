import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialTeam.announcements.title} — MENAO`,
  robots: { index: false },
};

/**
 * Annonces MENAO (F-199, lot 88, ADR 0399). Affichées par le navigateur (ADR 0418) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialAnnouncementsPage() {
  const space = await getCommercialSpace("/commercial/annonces");
  return (
    <Seed
      queryKey={commercialKey("annonces")}
      seed={journeeLoaders.annonces(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
