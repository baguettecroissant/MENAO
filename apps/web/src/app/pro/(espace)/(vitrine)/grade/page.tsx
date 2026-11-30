import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { GRADE_KEY } from "@/lib/artisan/menu-queries";
import { loadGradeView } from "@/lib/artisan/menu-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.grade.title} — MENAO` };

/**
 * « Mon grade MENAO » (F-24) : progression de l'artisan (artisan_grade), objectifs, badges et
 * récompense du niveau 5, livraison pré-remplie avec l'adresse de l'entreprise. L'écran est
 * affiché par le navigateur (ADR 0414) ; le serveur envoie la vue au cache.
 */
export default function GradePage() {
  return <Seed queryKey={GRADE_KEY} seed={loadGradeView()} />;
}
