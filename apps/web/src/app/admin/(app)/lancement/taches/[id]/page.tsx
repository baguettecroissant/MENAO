import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const t = fr.admin.launch;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Adresse de création : /admin/lancement/taches/nouvelle (?membre=… pour le responsable). */
const NEW = "nouvelle";

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

/**
 * Création ou modification d'une tâche de lancement (F-66, ADR 0208), puis suppression confirmée.
 * Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchTaskPage({
  params,
  searchParams,
}: PageProps<"/admin/lancement/taches/[id]">) {
  const { id } = await params;
  const isNew = id === NEW;
  if (!isNew && !UUID.test(id)) notFound();
  const space = await requireView("croissance");
  const query = await searchParams;
  return isNew ? (
    <AdminSeed space={space} kind="lancement-taches-nouvelle" searchParams={query} />
  ) : (
    <AdminSeed space={space} kind="lancement-taches-fiche" id={id} searchParams={query} />
  );
}
