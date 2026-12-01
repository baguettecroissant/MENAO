import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialResults.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Mes gains » des commerciaux (F-65, lot 3, ADR 0207 ; ma semaine, ADR 0381 ; gains, ADR 0397).
 * Affiché par le navigateur (ADR 0418) : la page vérifie le compte et envoie la vue au cache.
 */
export default async function CommercialResultsPage() {
  const space = await getCommercialSpace();
  return (
    <Seed
      queryKey={commercialKey("resultats")}
      seed={resultatsLoaders.resultats(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
