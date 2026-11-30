import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { loadLibraryPageView } from "@/lib/artisan/library-page-view";
import { LIBRARY_KEY } from "@/lib/artisan/library-queries";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.library.title} — MENAO` };

/**
 * Bibliothèque d'ouvrages et marge (F-141, ADR 0293), onglet d'Argent : ouvrages (prix, coût,
 * marge en euros et en taux de marque), fournitures, réglages de chiffrage. Remplie avec les
 * anciens devis à la première ouverture. Patron et chef d'équipe seulement. L'écran est affiché
 * par le navigateur (ADR 0412, 0413) ; le serveur envoie la bibliothèque au cache.
 */
export default async function LibraryPage() {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return <Seed queryKey={LIBRARY_KEY} seed={loadLibraryPageView(supabase, artisanId)} />;
}
