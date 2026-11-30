import { teamCan } from "@menao/core";
import type { Metadata } from "next";
import { InvoicesApp } from "@/components/pro/app/money-apps";
import { fr } from "@/i18n/fr";
import { fetchInvoices } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.invoices.title} — MENAO` };

/** Factures de l'artisan (F-35) : émises en son nom à chaque paiement, export pour le comptable. */
export default async function InvoicesPage() {
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  // Mode appli (ADR 0409) : la page n'attend pas la liste, envoyée ensuite au navigateur.
  return (
    <InvoicesApp
      artisanId={artisanId}
      seed={fetchInvoices(supabase, artisanId)}
      accounting={teamCan(teamPosition, "accounting")}
    />
  );
}
