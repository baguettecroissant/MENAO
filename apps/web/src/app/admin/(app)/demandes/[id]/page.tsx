import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${fr.admin.followUp.requests.title} — ${fr.admin.title}`,
};

/**
 * Fiche d'une demande (F-53, ADR 0046) : besoin du client, critères, photos, réponse de chaque
 * artisan contacté et chantier ouvert ; coordonnées du client pour le support. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminRequestPage({ params }: PageProps<"/admin/demandes/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="demandes-fiche" id={id} />;
}
