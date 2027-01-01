import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.me.title} — MENAO`,
  robots: { index: false },
};

/** « Mon espace » (F-514, ADR 0673) : ce que le conseiller est seul à voir. Affiché par le navigateur (ADR 0418). */
export default async function CommercialMePage() {
  const space = await getCommercialSpace("/commercial/moi");
  return (
    <Seed
      queryKey={commercialKey("gains")}
      seed={resultatsLoaders.gains(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
