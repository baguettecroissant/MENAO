import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.journal;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Journal d'audit (spec §13, ADR 0052) : actions de l'équipe et actions automatiques, reliées à la
 * fiche concernée.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AuditLogPage({ searchParams }: PageProps<"/admin/journal">) {
  const space = await requireView("reglages");
  return <AdminSeed space={space} kind="journal" searchParams={await searchParams} />;
}
