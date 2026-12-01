import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

// Même forme que l'aiguillage du navigateur (`matchPath`) : sans écran, la page resterait vide.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${fr.commercialField.tour.title} — MENAO`,
  robots: { index: false },
};

/**
 * Bilan d'une tournée (F-194, ADR 0394). Affiché par le navigateur (ADR 0418) : la page vérifie
 * l'accès et envoie la vue au cache ; une tournée en cours renvoie à « Ma tournée » depuis l'écran.
 */
export default async function TourSummaryPage({ params }: PageProps<"/commercial/tournee/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await getCommercialSpace(`/commercial/tournee/${id}`);
  return (
    <Seed
      queryKey={commercialKey("tournee-bilan", id)}
      seed={journeeLoaders["tournee-bilan"](space, id)}
      family={COMMERCIAL_KEY}
    />
  );
}
