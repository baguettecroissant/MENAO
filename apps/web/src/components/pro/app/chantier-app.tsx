"use client";

import { useQueryClient } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { useEffect } from "react";
import { ChantierAppointmentView } from "@/components/pro/chantier-appointment";
import { ArtisanFollowUpView } from "@/components/pro/chantier-follow-up";
import { ChantierTeamCard } from "@/components/pro/chantier-team";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import type { ChantierView } from "@/lib/artisan/chantier-view";
import { refreshChantierView } from "@/lib/artisan/chantier-view-actions";
import { quoteEditorQuery } from "@/lib/artisan/quote-editor-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";

/** Étape du chantier, visite ou message : la fiche se relit. */
const LIVE: readonly LiveTable[] = [
  { table: "chantier_events" },
  { table: "appointments" },
  { table: "messages" },
];

const chantierKey = (id: string) => [...PRO_KEY, "chantier", id] as const;

/**
 * Fiche d'un chantier en mode appli (F-211, ADR 0410) : déjà ouverte, elle s'affiche aussitôt
 * depuis le cache, puis prend les données fraîches ; relue en arrière-plan par une action serveur
 * (retour sur l'onglet, changement en direct).
 */
export function ChantierApp({
  id,
  artisanId,
  seed,
  tab,
  startConfirmed,
  today,
  now,
}: {
  id: string;
  artisanId: string;
  seed: Promise<ChantierView>;
  tab: "suivi" | "dossier";
  startConfirmed: boolean;
  today: string;
  now: Date;
}) {
  const key = chantierKey(id);
  const view = useSeededQuery({ queryKey: key, seed, queryFn: () => refreshChantierView(id) });
  useLiveRefresh(`chantier-${id}`, artisanId, LIVE, key);
  // Devis attendu (ADR 0411) : l'éditeur est lu d'avance, il s'ouvrira sans attendre.
  const queryClient = useQueryClient();
  const awaitingQuote =
    view.kind === "rdv" &&
    view.rights.money &&
    (view.c.chantier.status === "rdv_planifie" || view.c.chantier.status === "devis_en_revision");
  useEffect(() => {
    if (awaitingQuote) void queryClient.prefetchQuery(quoteEditorQuery(id));
  }, [awaitingQuote, id, queryClient]);
  if (view.kind === "absent") notFound();
  const teamCard = view.team ? <ChantierTeamCard chantierId={id} members={view.team} /> : null;

  if (view.kind === "suivi") {
    return (
      <ArtisanFollowUpView
        c={view.c}
        data={view.data}
        tab={tab}
        startConfirmed={startConfirmed}
        today={today}
        now={now}
        rights={view.rights}
        teamCard={teamCard}
      />
    );
  }
  return (
    <ChantierAppointmentView
      c={view.c}
      photoUrls={view.photoUrls}
      trades={view.trades}
      hasDraft={view.hasDraft}
      sentQuote={view.sentQuote}
      deposit={view.deposit}
      invoice={view.invoice}
      minDate={view.minDate}
      agenda={view.agenda}
      rights={view.rights}
      teamCard={teamCard}
    />
  );
}
