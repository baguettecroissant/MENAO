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

/** Plan de lancement des commerciaux (F-66, ADR 0208) ; le filtre (`vue`) est lu par l'écran. Affiché par le navigateur (ADR 0418). */
export default async function CommercialLaunchPage() {
  const space = await getCommercialSpace("/commercial/lancement");
  return (
    <Seed
      queryKey={commercialKey("lancement")}
      seed={journeeLoaders.lancement(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
