"use client";

import { teamCan } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SpaceExamplesNotice } from "@/components/pro/examples";
import { PlanLimitBanner } from "@/components/pro/plan-limit-banner";
import { RequestsTabs } from "@/components/pro/requests-tabs";
import { RequestsView } from "@/components/pro/requests-view";
import { fr } from "@/i18n/fr";
import { PRO_KEY, agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import {
  fetchRequestsData,
  requestsKey,
  type RequestsData,
  type RequestsSpace,
} from "@/lib/artisan/requests-data";
import { useLiveRefresh } from "@/lib/query/use-live-refresh";
import { useSeededQuery } from "@/lib/query/use-seeded-query";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.onboarding.requests;
const LIVE = [{ table: "requests", byArtisan: true }] as const;

/**
 * Page « Demandes » en mode appli (F-207, ADR 0406) : revisitée, elle s'affiche aussitôt depuis
 * le cache ; une nouvelle demande arrive en direct.
 */
export function RequestsApp({
  space,
  now,
  seed,
  examplesBase,
}: {
  space: RequestsSpace;
  now: Date;
  /** Début des liens des demandes d'exemple (ADR 0184). */
  examplesBase: string;
  seed: Promise<RequestsData>;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const data = useSeededQuery({
    queryKey: requestsKey(space.artisanId),
    seed,
    queryFn: async () =>
      fetchRequestsData(
        supabase,
        space,
        await queryClient.fetchQuery(agendaActivityQuery(supabase, space.artisanId)),
        new Date(),
      ),
  });
  useLiveRefresh("demandes", space.artisanId, LIVE, PRO_KEY);

  return (
    <RequestsView
      rows={data.rows}
      now={now}
      responseMinutes={data.responseMinutes}
      base={data.examples ? examplesBase : undefined}
      example={data.examples}
      notice={
        data.examples ? (
          <SpaceExamplesNotice />
        ) : space.teamPosition === "patron" ? (
          <PlanLimitBanner usage={data.usage} />
        ) : undefined
      }
      // Appels d'offres (ADR 0287) : pour qui gère l'argent (patron, chef d'équipe).
      tabs={teamCan(space.teamPosition, "money") ? <RequestsTabs current="demandes" /> : undefined}
      empty={data.empty ? <EmptyState illustration="demandes">{t.empty}</EmptyState> : undefined}
    />
  );
}
