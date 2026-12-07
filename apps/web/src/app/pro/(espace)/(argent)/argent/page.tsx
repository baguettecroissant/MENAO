import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchMoneyEnsemble, moneyEnsembleKey } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.proLive.money.title} — MENAO` };

/**
 * « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444), premier onglet de la rubrique. L'écran
 * est affiché par le navigateur (ADR 0413) ; le serveur vérifie le droit et envoie les données.
 */
export default async function MoneyEnsemblePage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return (
    <Seed queryKey={moneyEnsembleKey(artisanId)} seed={fetchMoneyEnsemble(supabase, artisanId)} />
  );
}
