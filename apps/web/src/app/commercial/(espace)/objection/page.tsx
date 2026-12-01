import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialCoach.objection.title} — MENAO`,
  robots: { index: false },
};

/**
 * Réponse express à une objection (F-198, lot 87, ADR 0398). Affichée par le navigateur
 * (ADR 0418) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialObjectionPage() {
  const space = await getCommercialSpace("/commercial/objection");
  return (
    <Seed
      queryKey={commercialKey("objection")}
      seed={journeeLoaders.objection(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
