import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { livreLoaders } from "@/lib/commercial/views/livre";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.guestbook.title} — MENAO`,
  robots: { index: false },
};

/** Livre d'or (F-514, ADR 0673) : les mots des artisans. Affiché par le navigateur (ADR 0418). */
export default async function CommercialGuestbookPage() {
  const space = await getCommercialSpace("/commercial/livre-dor");
  return (
    <Seed
      queryKey={commercialKey("livre-dor")}
      seed={livreLoaders["livre-dor"](space)}
      family={COMMERCIAL_KEY}
    />
  );
}
