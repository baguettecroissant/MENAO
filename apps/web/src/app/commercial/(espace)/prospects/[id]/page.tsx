import type { Metadata } from "next";
import { ProspectBlocked } from "@/components/commercial/app/screens/terrain-prospect-screen";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialProspects;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${t.detail.pageTitle} — MENAO`,
  robots: { index: false },
};

/**
 * Fiche d'un prospect (F-65, lot 2, ADR 0206). Affichée par le navigateur (ADR 0418) : la page
 * vérifie l'accès et envoie la fiche au cache. Une adresse qui n'est pas un identifiant n'a pas
 * d'écran : la page montre elle-même le même message qu'avant.
 */
export default async function CommercialProspectPage({
  params,
}: PageProps<"/commercial/prospects/[id]">) {
  const { id } = await params;
  const space = await getCommercialSpace();
  if (!UUID.test(id)) {
    const view = await terrainLoaders.prospect(space, id);
    return <ProspectBlocked reason={view.kind === "blocked" ? view.reason : "absent"} />;
  }
  return (
    <Seed
      queryKey={commercialKey("prospect", id)}
      seed={terrainLoaders.prospect(space, id)}
      family={COMMERCIAL_KEY}
    />
  );
}
