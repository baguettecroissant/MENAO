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

/** « Mes gains » (ADR 0207, 0397, 0453), ouvert depuis « Mon espace ». Affiché par le navigateur (ADR 0418). */
export default async function CommercialGainsPage() {
  const space = await getCommercialSpace("/commercial/gains");
  return (
    <Seed
      queryKey={commercialKey("gains")}
      seed={resultatsLoaders.gains(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
