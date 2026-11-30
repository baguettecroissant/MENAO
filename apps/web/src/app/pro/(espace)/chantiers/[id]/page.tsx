import { parisToday } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChantierApp } from "@/components/pro/app/chantier-app";
import { fr } from "@/i18n/fr";
import { loadChantierView } from "@/lib/artisan/chantier-view";
import { requireProSpace } from "@/lib/artisan/space";

const t = fr.pro.appointment;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Vue d'un rendez-vous (F-18), maquette « Vue d'un rendez-vous », jusqu'à l'acompte ; ensuite vue
 * du chantier (F-22). Mode appli (ADR 0410) : la page n'attend pas la fiche, envoyée ensuite au
 * cache du navigateur.
 */
export default async function ChantierPage({
  params,
  searchParams,
}: PageProps<"/pro/chantiers/[id]">) {
  const [{ id }, { onglet, demarrage }] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const { supabase, teamPosition, artisanId } = await requireProSpace();
  return (
    <ChantierApp
      id={id}
      artisanId={artisanId}
      seed={loadChantierView(supabase, teamPosition, id)}
      tab={onglet === "dossier" ? "dossier" : "suivi"}
      startConfirmed={demarrage === "confirme"}
      today={parisToday()}
      now={new Date()}
    />
  );
}
