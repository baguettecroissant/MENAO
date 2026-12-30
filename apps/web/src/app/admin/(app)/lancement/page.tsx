import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.launch;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Lancement (F-66, ADR 0208), onglet « Planning » (les chiffres et les codes de suivi sont dans
 * les onglets voisins, lot 2, ADR 0209). Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchPage({ searchParams }: PageProps<"/admin/lancement">) {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="lancement" searchParams={await searchParams} />;
}
