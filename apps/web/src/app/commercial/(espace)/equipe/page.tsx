import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { equipeLoaders } from "@/lib/commercial/views/equipe";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.lead.title} — MENAO`,
  robots: { index: false },
};

/** Espace du responsable (F-514, ADR 0673) : où en est l'équipe. Affiché par le navigateur (ADR 0418). */
export default async function LeadTeamPage() {
  const space = await getCommercialSpace("/commercial/equipe");
  return (
    <Seed
      queryKey={commercialKey("equipe")}
      seed={equipeLoaders.equipe(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
