import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadChantierView } from "@/lib/artisan/chantier-view";
import { requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.appointment.title} — MENAO` };

/**
 * Vue d'un rendez-vous (F-18) jusqu'à l'acompte, puis vue du chantier (F-22). Affichée par le
 * navigateur (`ChantierScreen`, ADR 0415) : la page vérifie l'accès et envoie la fiche au cache.
 */
export default async function ChantierPage({ params }: PageProps<"/pro/chantiers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, teamPosition } = await requireProSpace();
  return (
    <Seed
      queryKey={ficheKey("chantier", id)}
      seed={loadChantierView(supabase, teamPosition, id)}
    />
  );
}
