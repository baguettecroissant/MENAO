import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialGains.hero.upcoming} — MENAO`,
  robots: { index: false },
};

/**
 * « À venir » (F-197, lot 86, ADR 0397) : chaque prime possible et ce qu'il manque. Affiché par le
 * navigateur (ADR 0418) : la page vérifie le compte et envoie la vue au cache.
 */
export default async function CommercialUpcomingPage() {
  const space = await getCommercialSpace("/commercial/resultats/a-venir");
  return (
    <Seed
      queryKey={commercialKey("a-venir")}
      seed={resultatsLoaders["a-venir"](space)}
      family={COMMERCIAL_KEY}
    />
  );
}
