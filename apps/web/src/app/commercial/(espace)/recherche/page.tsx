import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

export const metadata: Metadata = {
  title: `${fr.commercialSearch.title} — MENAO`,
  robots: { index: false },
};

/**
 * Recherche de l'espace commercial (F-325, ADR 0511). L'écran est affiché par le navigateur
 * (ADR 0418) et interroge la base au fil de la frappe ; la page vérifie seulement l'accès.
 */
export default async function CommercialSearchPage() {
  await getCommercialSpace("/commercial/recherche");
  return null;
}
