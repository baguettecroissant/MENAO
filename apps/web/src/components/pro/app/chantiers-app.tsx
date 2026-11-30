"use client";

import { exampleChantierRows, spaceExamplesShown, type TeamPosition } from "@menao/core";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ChantiersView } from "@/components/pro/chantiers-view";
import { SpaceExamplesNotice } from "@/components/pro/examples";
import { fr } from "@/i18n/fr";
import { fetchActivity, type AgendaActivity } from "@/lib/artisan/agenda-data";
import { PRO_KEY, proActivityKey } from "@/lib/artisan/agenda-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.chantiers;

/** Étape de chantier, visite ou nouvelle demande : la liste se relit. */
const LIVE: readonly LiveTable[] = [
  { table: "chantier_events" },
  { table: "appointments" },
  { table: "requests", byArtisan: true },
];

/**
 * Chantiers de l'artisan en mode appli (F-209, ADR 0408) : la liste (partagée avec l'agenda,
 * l'accueil et les demandes) s'affiche aussitôt depuis le cache et se met à jour en direct.
 */
export function ChantiersApp({
  space,
  now,
  seed,
  examplesBase,
}: {
  space: { artisanId: string; teamPosition: TeamPosition; examplesHiddenAt: string | null };
  now: Date;
  seed: Promise<AgendaActivity>;
  examplesBase: string;
}) {
  const [supabase] = useState(createClient);
  const activity = useSeededQuery({
    queryKey: proActivityKey(space.artisanId),
    seed,
    queryFn: () => fetchActivity(supabase),
  });
  useLiveRefresh("chantiers", space.artisanId, LIVE, PRO_KEY);
  // Exemples pour le patron qui n'a encore rien reçu (ADR 0184).
  const examples =
    space.teamPosition === "patron" &&
    spaceExamplesShown({
      requests: activity.inbox.length,
      chantiers: activity.chantiers.length,
      hiddenAt: space.examplesHiddenAt,
    });
  const rows = activity.chantiers;

  return (
    <ChantiersView
      rows={examples ? exampleChantierRows(now) : rows}
      now={now}
      base={examples ? examplesBase : undefined}
      example={examples}
      notice={examples ? <SpaceExamplesNotice /> : undefined}
      empty={
        !examples && rows.length === 0 ? (
          <EmptyState illustration="chantiers">
            {/* Ouvrier (ADR 0241) : seulement les chantiers qui lui sont attribués. */}
            {space.teamPosition === "ouvrier" ? fr.pro.dashboard.worker.empty : t.empty}
          </EmptyState>
        ) : undefined
      }
    />
  );
}
