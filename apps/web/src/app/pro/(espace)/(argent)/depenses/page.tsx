import { parseExpenseFilter, parisToday, teamCan } from "@menao/core";
import type { Metadata } from "next";
import { ExpensesApp } from "@/components/pro/app/money-apps";
import { fr } from "@/i18n/fr";
import { fetchExpenses } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.expenses.title} — MENAO` };

/** Dépenses de l'artisan (F-62) : achats et leurs pièces, rattachés à ses chantiers. */
export default async function ExpensesPage({ searchParams }: PageProps<"/pro/depenses">) {
  const { statut, q } = await searchParams;
  const { supabase, teamPosition, artisanId } = await requireTeamPermission("money");
  // Mode appli (ADR 0409) : la page n'attend pas la liste, envoyée ensuite au navigateur.
  return (
    <ExpensesApp
      artisanId={artisanId}
      seed={fetchExpenses(supabase)}
      filter={parseExpenseFilter(statut)}
      query={typeof q === "string" ? q.slice(0, 100) : ""}
      today={parisToday()}
      accounting={teamCan(teamPosition, "accounting")}
    />
  );
}
