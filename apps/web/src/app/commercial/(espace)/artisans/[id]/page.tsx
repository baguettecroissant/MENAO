import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { artisansLoaders } from "@/lib/commercial/views/artisans";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${fr.commercialArtisans.title} — MENAO`,
  robots: { index: false },
};

/**
 * Fiche d'un artisan du conseiller (F-325, ADR 0511). Affichée par le navigateur (ADR 0418) ; la
 * base ne renvoie la fiche que d'un artisan rattaché au conseiller.
 */
export default async function CommercialArtisanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await getCommercialSpace(`/commercial/artisans/${id}`);
  return (
    <Seed
      queryKey={commercialKey("artisan", id)}
      seed={artisansLoaders.artisan(space, id)}
      family={COMMERCIAL_KEY}
    />
  );
}
