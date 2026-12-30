import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.launch.pace;
const s = t.settings;

export const metadata: Metadata = {
  title: `${s.title} · ${fr.admin.launch.title} — ${fr.admin.title}`,
};

/**
 * Réglages du rythme (F-184, lot 78, ADR 0381) : objectif commun, rythme par conseiller, objectifs
 * propres de certains conseillers.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchPaceSettingsPage({
  searchParams,
}: PageProps<"/admin/lancement/rythme/reglages">) {
  const space = await requireView("croissance");
  return (
    <AdminSeed space={space} kind="lancement-rythme-reglages" searchParams={await searchParams} />
  );
}
