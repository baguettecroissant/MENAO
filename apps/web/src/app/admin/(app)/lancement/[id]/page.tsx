import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.launch;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Tableau d'un membre de l'équipe de lancement (F-66, ADR 0208), ses résultats et ses codes de
 * suivi (lot 2, ADR 0209), puis sa fiche et son retrait. Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchMemberPage({
  params,
  searchParams,
}: PageProps<"/admin/lancement/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("croissance");
  return (
    <AdminSeed space={space} kind="lancement-fiche" id={id} searchParams={await searchParams} />
  );
}
