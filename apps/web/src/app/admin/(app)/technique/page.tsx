import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.ai;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Suivi de l'IA (ADR 0052) : appels aux modèles par fonction et par modèle sur la période.
 * Aucune donnée personnelle (ai_runs).
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AiMonitoringPage({ searchParams }: PageProps<"/admin/technique">) {
  const space = await requireView("reglages");
  return <AdminSeed space={space} kind="technique" searchParams={await searchParams} />;
}
