import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.candidates.test.title} — ${fr.admin.title}`,
};

/**
 * Test de vente en entretien (F-183, lot 77, ADR 0380) : le simulateur de l'espace conseiller,
 * ouvert depuis la fiche du candidat ; la note du coach s'ajoute à sa fiche. Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminCandidateTestPage({
  params,
}: PageProps<"/admin/candidats/[id]/test">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="candidats-fiche-test" id={id} />;
}
