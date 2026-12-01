import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialLaunch.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Mon planning » des commerciaux (F-66, ADR 0208). Affiché par le navigateur (ADR 0418) : la
 * page vérifie l'accès et envoie la vue au cache ; le filtre (`vue`) est lu par l'écran.
 */
export default async function CommercialPlanningPage() {
  const space = await getCommercialSpace();
  return (
    <Seed
      queryKey={commercialKey("planning")}
      seed={journeeLoaders.planning(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
