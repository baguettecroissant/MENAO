"use client";

import { sireneDisplayName } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Mail,
  MapPin,
  Mic,
  Route as RouteIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { CancelAppointmentForm } from "@/components/commercial/cancel-appointment-form";
import { TourCard } from "@/components/commercial/tour-card";
import { ObjectionCoach } from "@/components/commercial/coach/objection-coach";
import { HomeTodo } from "@/components/commercial/field/home-todo";
import { PushSettings } from "@/components/commercial/field/push-settings";
import { CallLink } from "@/components/commercial/prospect-forms";
import { AnnouncementCard } from "@/components/commercial/team/announcement-card";
import { EmptyState } from "@/components/empty-state";
import { LaunchBoard } from "@/components/launch/launch-board";
import { ListPanel } from "@/components/list-kit";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { SearchLink } from "@/components/commercial/search-link";
import { fr } from "@/i18n/fr";
import { commercialKey, commercialQuery } from "@/lib/commercial/queries";
import { formatDayFull, formatDayTime, formatMonthName, formatTime } from "@/lib/format";
import { parseLaunchView } from "@/lib/launch/board";

/**
 * Écrans du groupe « journee » de l'espace commercial, affichés par le navigateur (navigation sans
 * serveur, ADR 0418) : mêmes textes et même mise en page que les anciennes pages du serveur.
 */

const t = fr.commercialProspects;

type DayItem = {
  id: string;
  nom: string;
  commune: string | null;
  status: string;
  next_action_at: string;
  phone: string | null;
};

/** Un rendez-vous du jour : le prospect (lien vers sa fiche), l'heure, et Appeler s'il y a un numéro. */
function DayRow({ item }: { item: DayItem }) {
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3">
      <Link
        href={`/commercial/prospects/${item.id}` as Route}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-sm focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-[0.9375rem] font-medium">
            {sireneDisplayName(item.nom)}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[t.day.at(formatTime(item.next_action_at)), sireneDisplayName(item.commune)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      {item.phone && <CallLink phone={item.phone} label={t.day.call} />}
    </li>
  );
}

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`;

/** Carte sombre de la semaine (lot 106) : validés sur l'objectif, gains du mois et à venir. */
function WeekCard({
  week,
  monthCents,
  upcomingCents,
  monthName,
}: {
  week: { done: number; target: number | null } | null;
  monthCents: number | null;
  upcomingCents: number | null;
  monthName: string;
}) {
  const h = fr.commercialField.home.week;
  const done = week?.done ?? 0;
  const ratio = week?.target ? Math.min(1, done / week.target) : 0;
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <Link
      href={"/commercial/semaine" as Route}
      className="flex items-center gap-3.5 rounded-[1.375rem] bg-foreground px-4 py-3.5 text-white focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      <span className="relative flex size-[3.625rem] shrink-0 items-center justify-center">
        <svg viewBox="0 0 58 58" aria-hidden="true" className="absolute inset-0 -rotate-90">
          <circle
            cx="29"
            cy="29"
            r={r}
            fill="none"
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="6"
          />
          {ratio > 0 && (
            <circle
              cx="29"
              cy="29"
              r={r}
              fill="none"
              stroke="#f5b83d"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${c * ratio} ${c}`}
            />
          )}
        </svg>
        <b className="font-display text-lg tabular-nums">{done}</b>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[0.9375rem]">{h.title(done, week?.target ?? null)}</b>
        {monthCents !== null && (
          <span className="text-[0.8125rem] text-white/70">
            {h.money(euros(monthCents), monthName, upcomingCents ? euros(upcomingCents) : null)}
          </span>
        )}
        <span className="hidden text-[0.8125rem] font-semibold text-[#f5b83d] lg:block">
          {h.more}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-[1.125rem] shrink-0 text-white/60" />
    </Link>
  );
}

/**
 * Accueil du conseiller (F-65, ADR 0206 ; allégé au lot 106, ADR 0453) : sa semaine en une carte,
 * une seule liste « À faire » dans l'ordre (argent, artisans, relances, Bien démarrer), puis
 * aujourd'hui (rendez-vous, tournée) et la réponse aux objections. Le jour vient de la vue.
 */
export function DayScreen() {
  const { data: view } = useQuery(commercialQuery("journee"));
  if (!view) return <PageLoading />;
  const { today, appointments, camille } = view;
  const h = fr.commercialField.home;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[0.8125rem] font-medium text-muted-foreground first-letter:uppercase">
              {formatDayFull(view.now)}
            </span>
            <h1 className="font-display text-[2rem] leading-[1.05] font-extrabold tracking-[-0.03em] lg:text-[2.5rem]">
              {h.greeting(view.advisor)}
            </h1>
          </div>
          {view.active && <SearchLink className="max-lg:hidden" />}
        </div>

        {!view.commercial ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : !view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : view.error ? (
          <Alert tone="error">{t.errors.unavailable}</Alert>
        ) : (
          // Téléphone : la semaine, « À faire », aujourd'hui. Ordinateur : « À faire » à gauche.
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-7">
            <div className="lg:col-start-2 lg:row-start-1">
              <WeekCard
                week={view.week}
                monthCents={view.monthCents}
                upcomingCents={view.upcomingCents}
                monthName={formatMonthName(today.slice(0, 7))}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              {view.unread && <AnnouncementCard announcement={view.unread} />}
              <HomeTodo
                money={view.money}
                actions={view.actions}
                alerts={view.alerts}
                advisor={view.advisor}
                start={view.start}
                today={today}
              />
            </div>
            <div className="flex flex-col gap-3.5 lg:col-start-2 lg:row-start-2">
              <h2 className="px-0.5 font-display text-[1.3125rem] font-bold tracking-[-0.02em]">
                {h.today.title}
              </h2>
              {view.tour && <TourCard tour={view.tour} />}
              {appointments.length > 0 ? (
                <ListPanel label={t.day.appointments}>
                  {appointments.map((item) => (
                    <DayRow key={item.id} item={item} />
                  ))}
                </ListPanel>
              ) : (
                camille.length === 0 &&
                !view.tour && (
                  <div className="flex flex-col gap-1 rounded-[1.25rem] border border-dashed border-border-strong bg-surface px-4 py-3.5">
                    <b className="text-[0.9375rem]">{h.today.empty}</b>
                    <span className="text-[0.8125rem] leading-snug text-muted-foreground">
                      {h.today.emptyHint}
                    </span>
                  </div>
                )
              )}
              {camille.length > 0 && (
                <h3 className="mt-1 px-0.5 text-[0.8125rem] font-semibold text-muted-foreground">
                  {t.day.camille.title}
                </h3>
              )}
              {camille.map((rdv) => (
                <section
                  key={rdv.id}
                  aria-label={t.day.camille.title}
                  className="flex flex-col gap-2 rounded-[1.25rem] bg-surface px-4 py-3.5 shadow-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[0.9375rem] font-medium">
                        {[rdv.first_name, rdv.trade, rdv.city].filter(Boolean).join(" · ")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDayTime(rdv.starts_at)} · {t.day.camille.kinds[rdv.kind] ?? rdv.kind}
                      </span>
                    </span>
                    <CallLink phone={rdv.phone} label={t.day.call} />
                  </div>
                  <p className="text-sm break-words">{rdv.reason}</p>
                  {rdv.address && (
                    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                      <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      {rdv.address}, {rdv.city}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4">
                    <a
                      href={`mailto:${rdv.email}`}
                      className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary-strong underline-offset-2 hover:underline"
                    >
                      <Mail aria-hidden="true" className="size-4" />
                      {t.day.camille.email}
                    </a>
                    <CancelAppointmentForm id={rdv.id} />
                  </div>
                </section>
              ))}
              <div className="grid grid-cols-2 gap-2.5">
                {!view.tour && (
                  <Link
                    href={"/commercial/tournee" as Route}
                    className="flex flex-col gap-2.5 rounded-[1.25rem] bg-success-soft p-3.5 text-success focus-visible:ring-4 focus-visible:ring-success/20 focus-visible:outline-none"
                  >
                    <RouteIcon aria-hidden="true" className="size-[1.375rem]" />
                    <span className="flex flex-col gap-0.5">
                      <b className="text-[0.9375rem] leading-tight">{h.today.tour}</b>
                      <span className="hidden text-[0.78125rem] opacity-85 lg:block">
                        {h.today.tourHint}
                      </span>
                    </span>
                  </Link>
                )}
                <Link
                  href={"/commercial/objection" as Route}
                  className={`flex flex-col gap-2.5 rounded-[1.25rem] bg-warning-soft p-3.5 text-[#7c2d12] focus-visible:ring-4 focus-visible:ring-warning/20 focus-visible:outline-none ${view.tour ? "col-span-2" : ""}`}
                >
                  <Mic aria-hidden="true" className="size-[1.375rem]" />
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[0.9375rem] leading-tight">
                      {fr.commercialCoach.next.objection}
                    </b>
                    <span className="hidden text-[0.78125rem] opacity-85 lg:block">
                      {fr.commercialCoach.next.objectionHint}
                    </span>
                  </span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/**
 * « Mon planning » des commerciaux (F-66, ADR 0208) : leur tableau de lancement, avec leurs tâches
 * à cocher et, en lecture, les dates clés et tâches partagées. Le filtre (`vue`) est lu dans
 * l'adresse : il ne change que l'affichage.
 */
export function PlanningScreen() {
  const l = fr.commercialLaunch;
  const search = useSearchParams();
  const { data: view } = useQuery(commercialQuery("planning"));
  if (!view) return <PageLoading />;
  // Comme `searchParams` côté serveur : un paramètre répété n'est pas un filtre connu.
  const vue = search.getAll("vue");
  const plan = view.plan;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {l.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{l.intro}</p>
        </div>

        {!view.commercial ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : !view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !plan ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : !plan.member ? (
          <EmptyState illustration="agenda" title={l.notReady}>
            {l.notReadyText}
          </EmptyState>
        ) : (
          <LaunchBoard
            member={plan.member}
            tasks={plan.tasks}
            today={view.today}
            view={parseLaunchView(vue.length > 1 ? vue : vue[0])}
            path="/commercial/planning"
          />
        )}
      </div>
    </main>
  );
}

/** Annonces MENAO (F-199, lot 88, ADR 0399), les plus récentes d'abord. */
export function AnnouncementsScreen() {
  const a = fr.commercialTeam.announcements;
  const { data: view } = useQuery(commercialQuery("annonces"));
  if (!view) return <PageLoading />;
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/outils" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {a.back}
        </Link>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{a.title}</h1>
        {!view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : view.rows.length === 0 ? (
          <EmptyState illustration="documents">{a.empty}</EmptyState>
        ) : (
          view.rows.map((row) => <AnnouncementCard key={row.id} announcement={row} />)
        )}
      </div>
    </main>
  );
}

/** Réponse express à une objection (F-198, lot 87, ADR 0398). */
export function ObjectionScreen() {
  const o = fr.commercialCoach.objection;
  const { data: view } = useQuery(commercialQuery("objection"));
  if (!view) return <PageLoading />;
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/outils" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {o.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {o.title}
          </h1>
          <p className="text-[0.9375rem] text-label">{o.intro}</p>
        </div>
        {view.active ? (
          <ObjectionCoach />
        ) : (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        )}
      </div>
    </main>
  );
}

/**
 * « Être prévenu au bon moment » (F-196, lot 85, ADR 0396) : notifications sur ce téléphone et
 * choix des types reçus. Étape « Notifications » de « Bien démarrer ».
 */
export function NotificationsScreen() {
  const p = fr.commercialField.moments.push;
  const queryClient = useQueryClient();
  const { data: view } = useQuery(commercialQuery("notifications"));
  // Les choix s'enregistrent sans relire la page : en quittant l'écran, la vue est marquée à
  // relire, et des choix relus différents redessinent les réglages (gardés en mémoire sinon).
  useEffect(
    () => () =>
      void queryClient.invalidateQueries({
        queryKey: commercialKey("notifications"),
        exact: true,
        refetchType: "none",
      }),
    [queryClient],
  );
  if (!view) return <PageLoading />;
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/demarrer" as Route}
          className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {fr.commercialField.nav.start}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] leading-tight font-medium tracking-tight sm:text-[2.25rem]">
            {p.title}
          </h1>
          <p className="text-[0.9375rem] text-label">{p.intro}</p>
        </div>
        {!view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          <PushSettings key={JSON.stringify(view.prefs)} prefs={view.prefs} />
        )}
      </div>
    </main>
  );
}
