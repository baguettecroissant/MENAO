import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { outilsLoaders } from "@/lib/commercial/views/outils";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.tools.title} — MENAO`,
  robots: { index: false },
};

/** « Outils » (F-229, F-506, ADR 0673). Affiché par le navigateur (ADR 0418). */
export default async function CommercialToolsPage() {
  const space = await getCommercialSpace("/commercial/outils");
  return (
    <Seed
      queryKey={commercialKey("outils")}
      seed={outilsLoaders.outils(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
