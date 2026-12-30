import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.commercialTeam.map.title} — ${fr.admin.title}` };

/**
 * Carte des zones du 06 (F-199, lot 88, ADR 0399) : pour chaque commune, la part des artisans du
 * fichier suivis ou visités depuis 30 jours ; les zones vides d'abord, à confier. Admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminCommercialMapPage() {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="commerciaux-carte" />;
}
