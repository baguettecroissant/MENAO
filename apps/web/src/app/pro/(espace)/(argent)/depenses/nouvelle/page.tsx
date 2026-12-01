import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { proActivityKey } from "@/lib/artisan/agenda-queries";
import { artisanActivity, requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.expenses.form.newTitle} — MENAO` };

/**
 * Nouvelle dépense (F-62) : pièce en photo ou en PDF, lue par l'IA, puis vérifiée. Affichée par
 * le navigateur (`NewExpenseScreen`, ADR 0416) : la page envoie les chantiers proposés au cache.
 */
export default async function NewExpensePage() {
  const { artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={proActivityKey(artisanId)} seed={artisanActivity()} />;
}
