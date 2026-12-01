import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { AVAILABILITY_KEY } from "@/lib/artisan/space-queries";
import { loadAvailabilityView } from "@/lib/artisan/space-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.agenda.availability.title} — MENAO` };

/**
 * « Mes disponibilités » (F-44) : statut, horaires, absences, abonnement .ics. Affichées par le
 * navigateur (`AvailabilityPageScreen`, ADR 0416) : la page vérifie l'accès et envoie la vue.
 */
export default async function AvailabilityPage() {
  await requireTeamPermission("agenda");
  return <Seed queryKey={AVAILABILITY_KEY} seed={loadAvailabilityView()} />;
}
