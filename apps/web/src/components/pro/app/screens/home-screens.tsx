"use client";

import { exampleChantierRows, spaceExamplesShown, teamCan, upcomingAgenda } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { ChantiersView } from "@/components/pro/chantiers-view";
import { DashboardView, HelloLoading, WorkerDashboardView } from "@/components/pro/dashboard-view";
import { ExamplesCard, SpaceExamplesNotice } from "@/components/pro/examples";
import { StartImport } from "@/components/pro/import/start-import";
import { PlanLimitBanner, TrialSummaryBanner } from "@/components/pro/plan-limit-banner";
import { SoftwareBanner } from "@/components/pro/software-plan";
import { RequestsTabs } from "@/components/pro/requests-tabs";
import { RequestsView } from "@/components/pro/requests-view";
import { TeamCard, useTeamDays } from "@/components/pro/live/team-card";
import { comingWeather, useWeather, WeatherLine } from "@/components/pro/live/weather-line";
import { WorkerDay } from "@/components/pro/live/worker-day";
import { RequestPreview } from "@/components/pro/live/request-preview";
import { fr } from "@/i18n/fr";
import { PRO_KEY, agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import {
  chantierCardsKey,
  fetchChantierCards,
  NO_CHANTIER_CARDS,
} from "@/lib/artisan/chantier-cards-data";
import { dashboardModel } from "@/lib/artisan/dashboard-data";
import { EXAMPLES_BASE } from "@/lib/artisan/examples-base";
import { dashboardQuery, requestsQuery } from "@/lib/artisan/menu-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";

/**
 * Accueil, demandes et chantiers de l'espace pro, affichés par le navigateur (navigation sans
 * serveur, ADR 0414) : depuis le cache dès le clic, puis avec les données fraîches ; les
 * changements arrivent en direct.
 */

/** Nouvelle demande, étape de chantier, visite ou jour de travaux : l'écran se relit. */
const LIVE: readonly LiveTable[] = [
  { table: "requests", byArtisan: true },
  { table: "chantier_events" },
  { table: "appointments" },
];
/** Consigne donnée ou cochée (F-487). */
const LIVE_TEAM: readonly LiveTable[] = [{ table: "team_instructions", byArtisan: true }];

const TEAM_KEY = [...PRO_KEY, "equipe"] as const;

/** Tableau de bord artisan (F-16) ; ouvrier (ADR 0241) : ses rendez-vous et ses chantiers. */
export function DashboardScreen() {
  const space = useProSpace();
  return space.teamPosition === "ouvrier" ? <WorkerDashboard /> : <OwnerDashboard />;
}

function OwnerDashboard() {
  const space = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const queryClient = useQueryClient();
  const { data } = useQuery(dashboardQuery(queryClient, supabase, space));
  useLiveRefresh("accueil", space.artisanId, LIVE, PRO_KEY);
  useLiveRefresh("equipe", space.artisanId, LIVE_TEAM, TEAM_KEY);
  const weather = comingWeather(useWeather(data?.examples === false), now);
  if (!data) return <PageLoading cover={<HelloLoading />} />;
  const patron = space.teamPosition === "patron";
  return (
    <DashboardView
      {...dashboardModel(data, space, now)}
      {...(space.software && { grade: null })}
      team={data.examples ? null : <TeamCard />}
      weather={weather && <WeatherLine {...weather} />}
      banner={
        <>
          {data.examples ? (
            <ExamplesCard />
          ) : space.software ? (
            patron && <SoftwareBanner software={space.software} />
          ) : patron ? (
            <>
              <TrialSummaryBanner summary={data.trial} now={now} />
              <PlanLimitBanner usage={data.usage} />
            </>
          ) : null}
          {patron && <StartImport />}
        </>
      }
    />
  );
}

function WorkerDashboard() {
  const space = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const { data: activity } = useQuery(agendaActivityQuery(supabase, space.artisanId));
  useLiveRefresh("accueil", space.artisanId, LIVE, PRO_KEY);
  useLiveRefresh("equipe", space.artisanId, LIVE_TEAM, TEAM_KEY);
  const days = useTeamDays();
  if (!activity || days === undefined) return <PageLoading cover={<HelloLoading />} />;
  const { chantiers } = activity;
  return (
    <WorkerDashboardView
      now={now}
      firstName={space.firstName}
      company={space.company}
      day={days && <WorkerDay days={days} />}
      appointments={upcomingAgenda(
        chantiers.map((c) => ({
          ...c,
          appointmentAt: c.appointment_at as string | null,
          startAt: c.start_at as string | null,
        })),
        now,
        8,
      ).map(({ kind, at, row }) => ({
        kind,
        chantierId: row.chantier_id,
        startsAt: at,
        title: row.title,
        place: row.adresse || [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
        client: null,
      }))}
      chantiers={chantiers}
    />
  );
}

/** Demandes reçues (F-16, F-17) ; tant que l'artisan n'a rien reçu : demandes d'exemple. */
export function RequestsScreen() {
  const space = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const queryClient = useQueryClient();
  const { data } = useQuery(requestsQuery(queryClient, supabase, space));
  useLiveRefresh("demandes", space.artisanId, LIVE, PRO_KEY);
  if (!data) return <PageLoading cover={<HelloLoading />} />;
  const t = fr.pro.onboarding.requests;
  return (
    <RequestsView
      rows={data.rows}
      now={now}
      responseMinutes={data.responseMinutes}
      base={data.examples ? EXAMPLES_BASE : undefined}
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
      // Lot 102 (ADR 0444) : en grand écran, la demande choisie à côté de la liste (hors exemples).
      preview={
        data.examples
          ? undefined
          : (id) => (
              <RequestPreview
                key={id}
                id={id}
                row={data.rows.find((r) => r.request_id === id)}
                now={now}
              />
            )
      }
    />
  );
}

/** Chantiers de l'artisan (F-18) : la liste est partagée avec l'agenda, l'accueil et les demandes. */
export function ChantiersScreen() {
  const space = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const queryClient = useQueryClient();
  const { data: activity } = useQuery(agendaActivityQuery(supabase, space.artisanId));
  // Photos et argent des cartes (lot 102) : lus après la liste, qui s'affiche avec les tuiles.
  const money = teamCan(space.teamPosition, "money");
  const { data: cards } = useQuery({
    queryKey: chantierCardsKey(space.artisanId, money),
    queryFn: () => (activity ? fetchChantierCards(supabase, activity, money) : NO_CHANTIER_CARDS),
    enabled: Boolean(activity),
  });
  // Téléphone (F-456) : les demandes encadrent la page. Le chef d'équipe a leur rubrique.
  const { data: requests } = useQuery({
    ...requestsQuery(queryClient, supabase, space),
    enabled: space.teamPosition === "patron",
  });
  useLiveRefresh("chantiers", space.artisanId, LIVE, PRO_KEY);
  if (!activity) return <PageLoading cover={<HelloLoading />} />;
  // Exemples pour le patron qui n'a encore rien reçu (ADR 0184).
  const examples =
    space.teamPosition === "patron" &&
    spaceExamplesShown({
      requests: activity.inbox.length,
      chantiers: activity.chantiers.length,
      hiddenAt: space.examplesHiddenAt,
    });
  const rows = activity.chantiers;
  const asks = requests?.examples === examples ? requests : undefined;
  return (
    <ChantiersView
      rows={examples ? exampleChantierRows(now) : rows}
      now={now}
      can={(task) =>
        teamCan(
          space.teamPosition,
          task === "faire_devis" || task === "revoir_devis" ? "money" : "chantierDecisions",
        )
      }
      {...(examples ? {} : cards)}
      requests={asks?.rows}
      base={examples ? EXAMPLES_BASE : undefined}
      example={examples}
      notice={examples ? <SpaceExamplesNotice /> : undefined}
      empty={
        !examples && rows.length === 0 ? (
          <EmptyState illustration="chantiers">
            {/* Ouvrier (ADR 0241) : seulement les chantiers qui lui sont attribués. */}
            {space.teamPosition === "ouvrier"
              ? fr.pro.dashboard.worker.empty
              : fr.pro.chantiers.empty}
          </EmptyState>
        ) : undefined
      }
    />
  );
}
