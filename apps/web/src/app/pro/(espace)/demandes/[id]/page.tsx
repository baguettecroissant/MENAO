import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadRequestView } from "@/lib/artisan/fiche-views";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.onboarding.requests.title} — MENAO` };

/**
 * Opportunité (F-17), maquette « Vue d'une opportunité » : fixer un rendez-vous ou refuser. Une
 * fois le rendez-vous fixé, la demande s'ouvre sur la vue du chantier (F-18). Affichée par le
 * navigateur (`RequestScreen`, ADR 0415) : la page vérifie l'accès et envoie la fiche au cache.
 */
export default async function ArtisanRequestPage({ params }: PageProps<"/pro/demandes/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireTeamPermission("requests");
  return (
    <Seed queryKey={ficheKey("demande", id)} seed={loadRequestView(supabase, id, artisanId)} />
  );
}
