import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.secretary.title} — ${fr.admin.title}` };

/**
 * Pilotes de la secrétaire (F-278, ADR 0474) : par artisan qui a une ligne de secrétaire, son
 * branchement et des compteurs d'appels, de transferts, de SMS et de minutes. Équipe MENAO (admin
 * et support). Affichée par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au
 * cache.
 */
export default async function AdminSecretaryPage() {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="secretaire" />;
}
