import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireAdmin } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.overview.title} — ${fr.admin.title}` };

/**
 * Page d'accueil du back-office (F-58, ADR 0045) : vue d'ensemble de toute la plateforme ;
 * `?pole=` filtre la file « À traiter » (ADR 0133). Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminOverviewPage() {
  const space = await requireAdmin();
  return <AdminSeed space={space} kind="accueil" />;
}
