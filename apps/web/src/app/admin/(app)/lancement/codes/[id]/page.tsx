import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const tl = fr.admin.launch;
const c = tl.codes;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${c.title} · ${tl.title} — ${fr.admin.title}` };

/**
 * Modification d'un code de suivi (F-66, lot 2, ADR 0209) : libellé, canal, responsable et état ;
 * le code lui-même est définitif. Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchCodePage({
  params,
}: PageProps<"/admin/lancement/codes/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="lancement-codes-fiche" id={id} />;
}
