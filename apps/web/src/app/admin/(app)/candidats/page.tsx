import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.candidates.title} — ${fr.admin.title}` };

/**
 * Candidats conseillers (F-183, lot 77, ADR 0380) : prochaine réunion d'information, provenance
 * des candidats sur 30 jours, liste filtrée par étape. Réservé aux admins. Affiché par le
 * navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminCandidatesPage({ searchParams }: PageProps<"/admin/candidats">) {
  const space = await requireView("commerciaux");
  return <AdminSeed space={space} kind="candidats" searchParams={await searchParams} />;
}
