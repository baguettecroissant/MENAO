import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialProspects.day.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Ma journée » des commerciaux (F-65, lot 2, ADR 0206). Affichée par le navigateur (ADR 0418) :
 * la page vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialDayPage() {
  const space = await getCommercialSpace();
  return (
    <Seed
      queryKey={commercialKey("journee")}
      seed={journeeLoaders.journee(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
