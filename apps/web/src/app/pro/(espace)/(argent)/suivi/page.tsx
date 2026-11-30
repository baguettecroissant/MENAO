import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchMoneyOverview, moneyOverviewKey } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.moneyOverview.title} — MENAO` };

/**
 * « Suivi » de la rubrique Argent (F-87, ADR 0237 ; maquette du lot 37). L'écran est affiché par
 * le navigateur (ADR 0413), qui renvoie aux devis si la formule ne le comprend pas.
 */
export default async function MoneyOverviewPage() {
  const { supabase } = await requireTeamPermission("money");
  return <Seed queryKey={moneyOverviewKey} seed={fetchMoneyOverview(supabase)} />;
}
