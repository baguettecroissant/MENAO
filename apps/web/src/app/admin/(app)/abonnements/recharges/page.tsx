import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.tabs.subscriptions.topUps} — ${fr.admin.title}`,
};

/**
 * Abonnements, onglet « Recharges de minutes » (ADR 0283, rangées avant dans le suivi de l'IA) :
 * recharges vendues ce mois-ci (ADR 0233) et minutes de voix consommées par chaque artisan
 * (ADR 0231), sur le mois en cours, heure de Paris. Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminTopUpsPage() {
  const space = await requireView("argent");
  return <AdminSeed space={space} kind="abonnements-recharges" />;
}
