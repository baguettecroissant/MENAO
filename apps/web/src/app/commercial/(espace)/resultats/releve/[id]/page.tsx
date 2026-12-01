import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${fr.commercialGains.steps.ctaShort} — MENAO`,
  robots: { index: false },
};

/**
 * Le relevé du mois et sa facture (F-197, lot 86, ADR 0397). Affiché par le navigateur (ADR
 * 0418) : la page vérifie le compte et envoie le relevé au cache ; la base ne renvoie que les
 * relevés du conseiller. Une adresse sans identifiant n'a pas d'écran : introuvable ici.
 */
export default async function CommercialStatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const space = await getCommercialSpace(`/commercial/resultats/releve/${id}`);
  if (!UUID.test(id)) notFound();
  return (
    <Seed
      queryKey={commercialKey("releve", id)}
      seed={resultatsLoaders.releve(space, id)}
      family={COMMERCIAL_KEY}
    />
  );
}
