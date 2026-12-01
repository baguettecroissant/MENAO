import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialTeam.hot;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Contacts chauds (F-199, lot 88, ADR 0399) : inscriptions pas finies, artisans venus de nos
 * publicités, demandes « Être rappelé ». Affichés par le navigateur (ADR 0418) : la page vérifie
 * l'accès et envoie la vue au cache.
 */
export default async function CommercialHotContactsPage() {
  const space = await getCommercialSpace("/commercial/contacts-chauds");
  return (
    <Seed
      queryKey={commercialKey("contacts")}
      seed={terrainLoaders.contacts(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
