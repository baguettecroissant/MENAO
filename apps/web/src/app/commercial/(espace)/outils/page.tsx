import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { outilsLoaders } from "@/lib/commercial/views/outils";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialField.tools.title} — MENAO`,
  robots: { index: false },
};

/**
 * Rubrique « Outils » de l'espace commercial (F-229, ADR 0427). Affichée par le navigateur
 * (ADR 0418, F-506) : la page vérifie le compte et envoie la vue au cache.
 */
export default async function CommercialToolsPage() {
  const space = await getCommercialSpace();
  return (
    <Seed
      queryKey={commercialKey("outils")}
      seed={outilsLoaders.outils(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
