import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialSpace;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };

/**
 * Accueil de l'espace commercial (F-65, ADR 0205) : son code, son lien et son QR code
 * d'inscription, puis les artisans inscrits avec ce code. Affiché par le navigateur (ADR 0418) :
 * la page vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialHomePage() {
  const space = await getCommercialSpace();
  // Le code, le lien et le QR sont dans « Inscrire un artisan » (ADR 0452) : cette page ne sert
  // plus qu'à l'accueil de la démo ouverte par lien. Le compte de démonstration arrive, comme un
  // conseiller, sur « Aujourd'hui » (ADR 0544).
  if (!space.demo || space.demoAccount) {
    redirect(space.lead ? "/commercial/equipe" : "/commercial/journee");
  }
  return (
    <Seed
      queryKey={commercialKey("accueil")}
      seed={terrainLoaders.accueil(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
