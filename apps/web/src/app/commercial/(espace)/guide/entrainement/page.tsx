import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { demarrerLoaders } from "@/lib/commercial/views/demarrer";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: fr.commercialTraining.metaTitle,
  robots: { index: false },
};

/**
 * Simulateur d'entraînement (F-74, ADR 0224), rangé dans le guide terrain. Affiché par le
 * navigateur (`TrainingScreen`, ADR 0418) : la page vérifie l'accès et envoie les dernières
 * séances au cache ; `router.refresh()` après une séance la relit.
 */
export default async function CommercialTrainingPage() {
  const space = await getCommercialSpace("/commercial/guide/entrainement");
  return (
    <Seed
      queryKey={commercialKey("entrainement")}
      seed={demarrerLoaders.entrainement(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
