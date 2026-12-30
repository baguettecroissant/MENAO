import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.tabs.subscriptions.menaoInvoices} — ${fr.admin.title}`,
};

/**
 * Abonnements, onglet « Factures de MENAO » (lot 123, lot F, F-319, ADR 0507) : factures Stripe
 * envoyées en facture électronique par Menao France et factures reçues de ses fournisseurs.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminMenaoInvoicesPage() {
  const space = await requireView("argent");
  return <AdminSeed space={space} kind="abonnements-factures" />;
}
