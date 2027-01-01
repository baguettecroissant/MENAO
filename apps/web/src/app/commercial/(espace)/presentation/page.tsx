import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { presentationLoaders } from "@/lib/commercial/views/presentation";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.booklet.title} — MENAO`,
  robots: { index: false },
};

/** La présentation à envoyer (F-514, ADR 0673). Affiché par le navigateur (ADR 0418). */
export default async function CommercialBookletPage() {
  const space = await getCommercialSpace("/commercial/presentation");
  return (
    <Seed
      queryKey={commercialKey("presentation")}
      seed={presentationLoaders.presentation(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
