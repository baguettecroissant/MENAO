import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.launch.pace;

export const metadata: Metadata = {
  title: `${t.title} · ${fr.admin.launch.title} — ${fr.admin.title}`,
};

/**
 * Onglet « Rythme » du lancement (F-184, lot 78, ADR 0381). Réservé aux admins (double
 * authentification).
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchPacePage({
  searchParams,
}: PageProps<"/admin/lancement/rythme">) {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="lancement-rythme" searchParams={await searchParams} />;
}
