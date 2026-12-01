import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialField.tour.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Ma tournée » (F-194, lot 83, ADR 0394). Affichée par le navigateur (ADR 0418) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialTourPage() {
  const space = await getCommercialSpace("/commercial/tournee");
  return (
    <Seed
      queryKey={commercialKey("tournee")}
      seed={journeeLoaders.tournee(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
