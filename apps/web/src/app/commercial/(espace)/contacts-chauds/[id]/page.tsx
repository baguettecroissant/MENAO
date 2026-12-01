import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HotContactSuspended } from "@/components/commercial/app/screens/terrain-contacts-screens";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialTeam.hot;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Contact chaud pris en main (F-199, ADR 0399). Affiché par le navigateur (ADR 0418) : la page
 * vérifie l'accès et envoie la fiche au cache. Une adresse qui n'est pas un identifiant n'a pas
 * d'écran : même réponse qu'avant (commercial suspendu, sinon page introuvable).
 */
export default async function CommercialHotContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const space = await getCommercialSpace(`/commercial/contacts-chauds/${id}`);
  if (!UUID.test(id)) {
    if (!space.active) return <HotContactSuspended />;
    notFound();
  }
  return (
    <Seed
      queryKey={commercialKey("contact", id)}
      seed={terrainLoaders.contact(space, id)}
      family={COMMERCIAL_KEY}
    />
  );
}
