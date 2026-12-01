import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { loadLibraryPageView } from "@/lib/artisan/library-page-view";
import { LIBRARY_KEY } from "@/lib/artisan/library-queries";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.library.invoices.title} — MENAO` };

/**
 * Prix d'achat repérés dans les factures (F-149, ADR 0311). Patron et chef d'équipe ; Premium et Ultimate (ADR 0363). Affiché par le navigateur
 * (ADR 0416) : la Bibliothèque en cache apporte les droits et les prix.
 */
export default async function InvoicePricesPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={LIBRARY_KEY} seed={loadLibraryPageView(supabase, artisanId)} />;
}
