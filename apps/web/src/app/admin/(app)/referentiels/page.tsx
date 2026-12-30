import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.references;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Listes de métiers, travaux et pièces (F-57, ADR 0052) : ajout, libellé, ordre et activation,
 * journalisés ; jamais de suppression.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function ReferencesPage() {
  const space = await requireView("reglages");
  return <AdminSeed space={space} kind="referentiels" />;
}
