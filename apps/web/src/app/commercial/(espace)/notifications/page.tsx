import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { journeeLoaders } from "@/lib/commercial/views/journee";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialField.moments.push.title} — MENAO`,
  robots: { index: false },
};

/**
 * « Être prévenu au bon moment » (F-196, lot 85, ADR 0396). Affiché par le navigateur
 * (ADR 0418) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function CommercialNotificationsPage() {
  const space = await getCommercialSpace("/commercial/notifications");
  return (
    <Seed
      queryKey={commercialKey("notifications")}
      seed={journeeLoaders.notifications(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
