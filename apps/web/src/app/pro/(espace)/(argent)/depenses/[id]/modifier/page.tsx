import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { proActivityKey } from "@/lib/artisan/agenda-queries";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadExpenseView } from "@/lib/artisan/fiche-views";
import { artisanActivity, requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.expenses.form.editTitle} — MENAO` };

/**
 * Modification d'une dépense (F-62). Affichée par le navigateur (`EditExpenseScreen`, ADR 0416) :
 * la page vérifie l'accès et envoie la dépense et les chantiers proposés au cache.
 */
export default async function EditExpensePage({
  params,
}: PageProps<"/pro/depenses/[id]/modifier">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireTeamPermission("money");
  return (
    <>
      <Seed queryKey={ficheKey("depense", id)} seed={loadExpenseView(supabase, id)} />
      <Seed queryKey={proActivityKey(artisanId)} seed={artisanActivity()} />
    </>
  );
}
