import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.followUp.chantiers.title} — ${fr.admin.title}`,
};

/**
 * Suivi des chantiers (F-53, ADR 0046) : étape, parties, montants et dernière activité. Affiché
 * par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminChantiersPage({ searchParams }: PageProps<"/admin/chantiers">) {
  const space = await requireView("clients");
  return <AdminSeed space={space} kind="chantiers" searchParams={await searchParams} />;
}
