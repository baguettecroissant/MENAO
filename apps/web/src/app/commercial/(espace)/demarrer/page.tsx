import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { demarrerLoaders } from "@/lib/commercial/views/demarrer";
import { Seed } from "@/lib/query/seed";
import type { AnyRoute } from "@/lib/route";

export const metadata: Metadata = {
  title: `${fr.commercialField.nav.start} — MENAO`,
  robots: { index: false },
};

/**
 * « Bien démarrer » des conseillers (F-194, lot 83, ADR 0394). Affiché par le navigateur
 * (`StartScreen`, ADR 0418) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialStartPage({
  searchParams,
}: PageProps<"/commercial/demarrer">) {
  const arrival = (await searchParams).arrivee === "1";
  const space = await getCommercialSpace("/commercial/demarrer");
  const seed = demarrerLoaders.demarrer(space);
  // À la connexion (homePathForRole) : un conseiller prêt, badge vu, pièces à jour, va droit à
  // « Aujourd'hui », avant tout affichage.
  if (arrival) {
    const view = await seed;
    if (view.kind === "ok" && view.goToday) redirect("/commercial/journee" as AnyRoute);
  }
  return <Seed queryKey={commercialKey("demarrer")} seed={seed} family={COMMERCIAL_KEY} />;
}
