"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardView } from "@/components/pro/dashboard-view";
import { ExamplesCard } from "@/components/pro/examples";
import { PlanLimitBanner } from "@/components/pro/plan-limit-banner";
import { PRO_KEY, agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import {
  dashboardKey,
  dashboardModel,
  fetchDashboardData,
  type DashboardData,
  type DashboardSpace,
} from "@/lib/artisan/dashboard-data";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";
import { createClient } from "@/lib/supabase/client";

/** Nouvelle demande, étape de chantier, visite ou jour de travaux : l'accueil se relit. */
const LIVE: readonly LiveTable[] = [
  { table: "requests", byArtisan: true },
  { table: "chantier_events" },
  { table: "appointments" },
];

/**
 * Accueil de l'espace pro en mode appli (F-207, ADR 0406) : revisité, il s'affiche aussitôt depuis
 * le cache, puis se met à jour ; les changements arrivent en direct.
 */
export function DashboardApp({
  space,
  now,
  year,
  seed,
}: {
  space: DashboardSpace;
  now: Date;
  year: string | null;
  seed: Promise<DashboardData>;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const data = useSeededQuery({
    queryKey: dashboardKey(space.artisanId),
    seed,
    queryFn: async () =>
      fetchDashboardData(
        supabase,
        space,
        await queryClient.fetchQuery(agendaActivityQuery(supabase, space.artisanId)),
      ),
  });
  useLiveRefresh("accueil", space.artisanId, LIVE, PRO_KEY);
  const patron = space.teamPosition === "patron";

  return (
    <DashboardView
      {...dashboardModel(data, space, now, year)}
      banner={
        data.examples ? <ExamplesCard /> : patron ? <PlanLimitBanner usage={data.usage} /> : null
      }
    />
  );
}
