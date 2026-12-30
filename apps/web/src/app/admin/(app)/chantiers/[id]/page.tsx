import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = {
  title: `${fr.admin.followUp.chantiers.title} — ${fr.admin.title}`,
};

/**
 * Fiche d'un chantier (F-53, ADR 0046) : historique des événements, devis, paiements et documents ;
 * les messages entre le client et l'artisan restent privés. Affiché par le navigateur (ADR 0419) :
 * la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminChantierPage({ params }: PageProps<"/admin/chantiers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="chantiers-fiche" id={id} />;
}
