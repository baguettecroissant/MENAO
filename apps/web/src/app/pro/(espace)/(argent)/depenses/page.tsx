import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import {
  expenseInboundAddressKey,
  expenseInboxKey,
  expensesKey,
  fetchExpenseInboundAddress,
  fetchExpenseInbox,
  fetchExpenses,
} from "@/lib/artisan/money-data";
import { einvoiceKey, fetchEInvoiceConnection } from "@/lib/artisan/einvoice-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.expenses.title} — MENAO` };

/**
 * Dépenses de l'artisan (F-62) : achats et leurs pièces, rattachés à ses chantiers. L'écran est
 * affiché par le navigateur (ADR 0413) ; le serveur envoie la liste au cache.
 */
export default async function ExpensesPage() {
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  return (
    <>
      <Seed queryKey={expensesKey(artisanId)} seed={fetchExpenses(supabase)} />
      {/* Pièces « À vérifier » (F-302, ADR 0495) : hors des dépenses tant qu'elles ne sont pas validées. */}
      <Seed queryKey={expenseInboxKey(artisanId)} seed={fetchExpenseInbox(supabase)} />
      {/* Adresse de transfert par e-mail (F-304, ADR 0497) : null tant que la réception est fermée. */}
      <Seed
        queryKey={expenseInboundAddressKey(artisanId)}
        seed={fetchExpenseInboundAddress(supabase)}
      />
      {/* Facture électronique (lot 120, ADR 0504) : relève à l'ouverture, responsable seulement. */}
      {teamPosition === "patron" && (
        <Seed queryKey={einvoiceKey(artisanId)} seed={fetchEInvoiceConnection(supabase)} />
      )}
    </>
  );
}
