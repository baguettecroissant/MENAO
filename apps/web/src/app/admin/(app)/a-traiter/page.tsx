import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireTeam } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.sections.tasks} — ${fr.admin.title}` };

/**
 * « À traiter » (F-479, ADR 0640) : la file de toute l'équipe, chacun selon ses droits. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function TasksPage() {
  const space = await requireTeam();
  return <AdminSeed space={space} kind="a-traiter" />;
}
