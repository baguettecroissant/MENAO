import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = {
  title: `${fr.admin.candidates.meetings.title} — ${fr.admin.title}`,
};

/**
 * Réunions d'information des candidats conseillers (F-183, lot 77, ADR 0380) : créneaux proposés
 * après la candidature, avec leur lien de visio ; inscrits, présents et absents ; annulation qui
 * prévient les inscrits. Réservé aux admins. Affiché par le navigateur (ADR 0419) : la page
 * vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminRecruitmentMeetingsPage() {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="candidats-reunions" />;
}
