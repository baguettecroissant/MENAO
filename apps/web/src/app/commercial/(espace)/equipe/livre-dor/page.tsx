import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { equipeLoaders } from "@/lib/commercial/views/equipe";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.guestbook.title} — MENAO`,
  robots: { index: false },
};

/** Le livre d'or de toute l'équipe. Affiché par le navigateur (ADR 0418). */
export default async function LeadGuestbookPage() {
  const space = await getCommercialSpace("/commercial/equipe/livre-dor");
  return (
    <Seed
      queryKey={commercialKey("equipe")}
      seed={equipeLoaders.equipe(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
