import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

// Titre de l'onglet : celui de la page, « Inscrire un artisan » (ADR 0427).
export const metadata: Metadata = {
  title: `${fr.commercialField.hub.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Mes inscriptions » (F-195, lot 84, ADR 0395) : les inscriptions préparées et leur avancement,
 * puis tous les inscrits avec le code. Affiché par le navigateur (ADR 0418) : la page vérifie
 * l'accès et envoie la vue au cache ; l'écran la relit toutes les 30 secondes.
 */
export default async function CommercialSignupsPage() {
  const space = await getCommercialSpace("/commercial/inscriptions");
  return (
    <Seed
      queryKey={commercialKey("inscriptions")}
      seed={terrainLoaders.inscriptions(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
