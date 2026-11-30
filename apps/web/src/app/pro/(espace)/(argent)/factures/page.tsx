import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchInvoices, invoicesKey } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.invoices.title} — MENAO` };

/**
 * Factures de l'artisan (F-35) : émises en son nom à chaque paiement, export pour le comptable.
 * L'écran est affiché par le navigateur (ADR 0413) ; le serveur envoie la liste au cache.
 */
export default async function InvoicesPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={invoicesKey(artisanId)} seed={fetchInvoices(supabase, artisanId)} />;
}
