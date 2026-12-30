import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.candidates.title} — ${fr.admin.title}` };

/**
 * Fiche d'un candidat commercial (F-183, lots 77 et 79, ADR 0380 et 0382) : grille d'entretien,
 * sa candidature (CV, LinkedIn), test de vente, étape et actions (démo, invitation, réponse
 * polie). Réservé aux admins. Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et
 * envoie la vue au cache.
 */
export default async function AdminCandidatePage({ params }: PageProps<"/admin/candidats/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="candidats-fiche" id={id} />;
}
