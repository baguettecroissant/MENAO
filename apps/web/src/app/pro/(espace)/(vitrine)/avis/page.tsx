import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { REVIEWS_KEY } from "@/lib/artisan/menu-queries";
import { loadReviewsView } from "@/lib/artisan/menu-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.reviews.title} — MENAO` };

/**
 * « Mes avis » (F-28) : score MENAO détaillé, tous les avis reçus (publiés ou masqués par
 * l'équipe), réponse publique et signalement, du plus récent au plus ancien. L'écran est affiché
 * par le navigateur (ADR 0414) ; le serveur envoie la vue au cache.
 */
export default function MyReviewsPage() {
  return <Seed queryKey={REVIEWS_KEY} seed={loadReviewsView()} />;
}
