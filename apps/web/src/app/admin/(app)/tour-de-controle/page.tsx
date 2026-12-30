import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.tower.title} — ${fr.admin.title}` };

/**
 * Tour de contrôle des demandes (F-221, ADR 0420) : par case (un métier dans un secteur), les
 * demandes dues et reçues, les artisans en retard, les campagnes publicitaires et le budget
 * conseillé. Affichée par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au
 * cache.
 */
export default async function AdminControlTowerPage({
  searchParams,
}: PageProps<"/admin/tour-de-controle">) {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="tour-de-controle" searchParams={await searchParams} />;
}
