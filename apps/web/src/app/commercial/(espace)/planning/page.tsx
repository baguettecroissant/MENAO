import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { planningLoaders } from "@/lib/commercial/views/planning";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.planning.title} — MENAO`,
  robots: { index: false },
};

/** « Ma semaine » (F-514, ADR 0673) : rendez-vous, appels et tournées. Affiché par le navigateur (ADR 0418). */
export default async function CommercialPlanningPage() {
  const space = await getCommercialSpace("/commercial/planning");
  return (
    <Seed
      queryKey={commercialKey("planning")}
      seed={planningLoaders.planning(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
