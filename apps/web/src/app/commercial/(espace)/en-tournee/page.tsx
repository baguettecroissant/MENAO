import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { planningLoaders } from "@/lib/commercial/views/planning";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.advisor.ride.label} — MENAO`,
  robots: { index: false },
};

/** « En tournée » (F-514, ADR 0673) : une visite à la fois. Affiché par le navigateur (ADR 0418). */
export default async function CommercialRidePage() {
  const space = await getCommercialSpace("/commercial/en-tournee");
  return (
    <Seed
      queryKey={commercialKey("en-tournee")}
      seed={planningLoaders["en-tournee"](space)}
      family={COMMERCIAL_KEY}
    />
  );
}
