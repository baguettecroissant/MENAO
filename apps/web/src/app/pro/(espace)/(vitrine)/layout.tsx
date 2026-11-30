import type { ReactNode } from "react";
import { requireTeamPermission } from "@/lib/artisan/space";

/**
 * Rubrique « Ma vitrine » du menu regroupé (ADR 0188), réservée au patron (ADR 0241). Les onglets
 * et les écrans sont affichés par le navigateur (ADR 0414) ; le serveur vérifie le droit.
 */
export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  await requireTeamPermission("storefront");
  return children;
}
