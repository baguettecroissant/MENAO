import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.calls.title} — ${fr.admin.title}` };

/**
 * « À appeler » (F-338, ADR 0521) : artisans qui ont demandé de l'aide dans leur inscription et
 * inscriptions bloquées. Équipe MENAO (admin et support). Affichée par le navigateur (ADR 0419) :
 * la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminCallsPage() {
  const space = await requireView("artisans");
  return <AdminSeed space={space} kind="appels" />;
}
