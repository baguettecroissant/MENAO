import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.leads.title} — ${fr.admin.title}` };

/**
 * Objectifs de demandes (F-131, ADR 0282) : pour chaque artisan validé, les demandes reçues du
 * mois face à son objectif, le rythme attendu à date, les 6 derniers mois et la cause probable
 * d'un manque. Les plus en difficulté d'abord. Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLeadTargetsPage({
  searchParams,
}: PageProps<"/admin/objectifs">) {
  const space = await requireView("artisans", "croissance");
  return <AdminSeed space={space} kind="objectifs" searchParams={await searchParams} />;
}
