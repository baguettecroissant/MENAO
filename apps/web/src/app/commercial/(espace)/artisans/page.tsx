import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { artisansLoaders } from "@/lib/commercial/views/artisans";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialArtisans.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Mes artisans » (F-325, ADR 0511) : les artisans inscrits avec le conseiller, ceux à suivre de
 * près d'abord. Affiché par le navigateur (ADR 0418) : la page vérifie l'accès et envoie la vue.
 */
export default async function CommercialArtisansPage() {
  const space = await getCommercialSpace("/commercial/artisans");
  return (
    <Seed
      queryKey={commercialKey("artisans")}
      seed={artisansLoaders.artisans(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
