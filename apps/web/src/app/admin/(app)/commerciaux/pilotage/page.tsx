import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.commercialTeam.pilot.title} — ${fr.admin.title}` };

/**
 * Pilotage des conseillers (F-199, lot 88, ADR 0399) : l'entonnoir de l'équipe (visites,
 * inscrits, validés, abonnés payants) puis chaque conseiller, sur la période choisie. Admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminCommercialPilotPage({
  searchParams,
}: PageProps<"/admin/commerciaux/pilotage">) {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="commerciaux-pilotage" searchParams={await searchParams} />;
}
