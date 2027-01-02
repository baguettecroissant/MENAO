import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { loadLibraryPageView } from "@/lib/artisan/library-page-view";
import { LIBRARY_KEY } from "@/lib/artisan/library-queries";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.reprise.title} — MENAO` };

/**
 * Reprendre ses données d'un autre logiciel (F-519, ADR 0676), dans toutes les offres. Patron
 * seulement. Affiché par le navigateur ; la bibliothèque sert à comparer les prix.
 */
export default async function ImportPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={LIBRARY_KEY} seed={loadLibraryPageView(supabase, artisanId)} />;
}
