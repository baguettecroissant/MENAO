import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialCoach.week.title} — MENAO`,
  robots: { index: false },
};

/**
 * Bilan du lundi (F-198, lot 87, ADR 0398). Affiché par le navigateur (ADR 0418) : la page vérifie
 * le compte et envoie la vue au cache ; l'avis sur les conseils la relit.
 */
export default async function CommercialWeekPage() {
  const space = await getCommercialSpace("/commercial/semaine");
  return (
    <Seed
      queryKey={commercialKey("semaine")}
      seed={resultatsLoaders.semaine(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
