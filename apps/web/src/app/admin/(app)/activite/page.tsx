import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireAdmin } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.activityLog;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Toute l'activité de la plateforme (ADR 0146) : 50 événements par page, filtre par catégorie.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminActivityPage({ searchParams }: PageProps<"/admin/activite">) {
  const space = await requireAdmin();
  return <AdminSeed space={space} kind="activite" searchParams={await searchParams} />;
}
