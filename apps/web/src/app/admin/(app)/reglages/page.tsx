import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.settingsPage;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Réglages (F-133, ADR 0284) : tous les réglages de la plateforme au même endroit, avec la
 * dernière modification de chacun ; onglet voisin : l'équipe.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminSettingsPage({ searchParams }: PageProps<"/admin/reglages">) {
  const space = await requireView("reglages");
  return <AdminSeed space={space} kind="reglages" searchParams={await searchParams} />;
}
