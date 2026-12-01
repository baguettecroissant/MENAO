import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { resultatsLoaders } from "@/lib/commercial/views/resultats";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = {
  title: `${fr.commercialGains.billing.title} — MENAO`,
  robots: { index: false },
};

/**
 * Informations de facturation du conseiller (F-197, lot 86, ADR 0397). Affiché par le navigateur
 * (ADR 0418) : la page vérifie le compte et envoie la vue au cache ; l'enregistrement la relit.
 */
export default async function CommercialBillingPage() {
  const space = await getCommercialSpace("/commercial/facturation");
  return (
    <Seed
      queryKey={commercialKey("facturation")}
      seed={resultatsLoaders.facturation(space)}
      family={COMMERCIAL_KEY}
    />
  );
}
