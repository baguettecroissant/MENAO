import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialTeam.challenge.eyebrow} — MENAO`,
  robots: { index: false },
};

/**
 * Défi d'équipe (F-199, lot 88, ADR 0399). Affiché par le navigateur (ADR 0418) : la page vérifie
 * le compte et envoie la vue au cache.
 */
export default async function CommercialChallengePage() {
  const space = await getCommercialSpace("/commercial/defi");
  return (
    <Seed
      queryKey={commercialKey("defi")}
      seed={resultatsLoaders.defi(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
