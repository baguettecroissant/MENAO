import { teamCan } from "@menao/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { TENDERS_KEY } from "@/lib/artisan/space-queries";
import { loadTendersView } from "@/lib/artisan/space-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.tenders.title} — MENAO` };

/**
 * Appels d'offres (F-136, ADR 0287) : onglet de Demandes pour le patron et le chef d'équipe.
 * Affichés par le navigateur (`TendersScreen`, ADR 0416) : la page vérifie l'accès et envoie la
 * liste au cache.
 */
export default async function TendersPage() {
  const { teamPosition } = await requireTeamPermission("money");
  if (!teamCan(teamPosition, "requests")) redirect("/pro/tableau-de-bord");
  return <Seed queryKey={TENDERS_KEY} seed={loadTendersView()} />;
}
