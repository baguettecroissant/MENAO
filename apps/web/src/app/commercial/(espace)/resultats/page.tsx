import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.results.title} — MENAO`,
  robots: { index: false },
};

/** « Mes résultats » (F-514, ADR 0673) : la semaine, les taux, l'équipe et le secteur. Affiché par le navigateur (ADR 0418). */
export default async function CommercialResultsPage() {
  const space = await getCommercialSpace("/commercial/resultats");
  return (
    <Seed
      queryKey={commercialKey("resultats")}
      seed={resultatsLoaders.resultats(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
