import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireDirection } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.settingsPage;

export const metadata: Metadata = { title: `${t.tabs.team} — ${fr.admin.title}` };

/**
 * Réglages, onglet « Équipe MENAO » (F-133, ADR 0284) : membres de l'équipe, changement et retrait
 * d'accès, invitation (ADR 0210).
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminTeamPage({ searchParams }: PageProps<"/admin/reglages/equipe">) {
  const space = await requireDirection();
  return <AdminSeed space={space} kind="reglages-equipe" searchParams={await searchParams} />;
}
