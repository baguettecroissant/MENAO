import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadExpenseView } from "@/lib/artisan/fiche-views";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.expenses.title} — MENAO` };

/**
 * Fiche d'une dépense (F-62). Affichée par le navigateur (`ExpenseScreen`, ADR 0415) : la page
 * vérifie l'accès et envoie la fiche au cache.
 */
export default async function ExpensePage({ params }: PageProps<"/pro/depenses/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireTeamPermission("money");
  return <Seed queryKey={ficheKey("depense", id)} seed={loadExpenseView(supabase, id)} />;
}
