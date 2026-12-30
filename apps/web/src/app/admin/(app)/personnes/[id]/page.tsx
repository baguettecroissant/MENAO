import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.admin.people.title} — ${fr.admin.title}` };

/**
 * Fiche d'une personne (F-52, ADR 0047) : compte, rôle, demandes, chantiers, dossiers et avis,
 * chacun menant à sa fiche ; lien vers la fiche artisan pour un artisan. Affiché par le navigateur
 * (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminPersonPage({ params }: PageProps<"/admin/personnes/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="personnes-fiche" id={id} />;
}
