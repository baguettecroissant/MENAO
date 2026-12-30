import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.admin.partners.editTitle} — ${fr.admin.title}` };

/**
 * Fiche d'un partenaire (F-59, ADR 0136) : liens à diffuser, chiffres, commissions (virement,
 * annulation) et coordonnées. Réservé aux admins. Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache (partenaire introuvable : l'écran affiche « page
 * introuvable »).
 */
export default async function AdminPartnerPage({
  params,
  searchParams,
}: PageProps<"/admin/partenaires/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const space = await requireView("commerciaux");
  return (
    <AdminSeed space={space} kind="partenaires-fiche" id={id} searchParams={await searchParams} />
  );
}
