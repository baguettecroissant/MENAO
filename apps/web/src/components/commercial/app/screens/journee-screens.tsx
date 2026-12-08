"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Flame,
  Mail,
  MapPin,
  Mic,
  Sparkles,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { CancelAppointmentForm } from "@/components/commercial/cancel-appointment-form";
import { NextActionCard } from "@/components/commercial/coach/next-action";
import { HomeHero } from "@/components/commercial/home-hero";
import { TourCard } from "@/components/commercial/tour-card";
import { ObjectionCoach } from "@/components/commercial/coach/objection-coach";
import { ArtisanAlerts } from "@/components/commercial/field/artisan-alerts";
import { HomeTodoCards } from "@/components/commercial/field/home-todo-cards";
import { PushSettings } from "@/components/commercial/field/push-settings";
import { CallLink } from "@/components/commercial/prospect-forms";
import { AnnouncementCard } from "@/components/commercial/team/announcement-card";
import { EmptyState } from "@/components/empty-state";
import { LaunchBoard } from "@/components/launch/launch-board";
import { ListPanel } from "@/components/list-kit";
import { PageLoading } from "@/components/page-loading";
import { Alert, ButtonLink, Card, CardTitle } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialKey, commercialQuery } from "@/lib/commercial/queries";
import {
  formatMonthName,
  formatDayShort,
  formatDayTime,
  formatTime,
  parisInputValues,
} from "@/lib/format";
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

/** Une ligne : le prospect (lien vers sa fiche), quand, et le bouton Appeler s'il y a un numéro. */
function DayRow({ item, when }: { item: DayItem; when: string }) {
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">
      <Link
        href={`/commercial/prospects/${item.id}` as Route}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-sm focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-[0.9375rem] font-medium">{item.nom}</span>
          <span className="truncate text-xs text-muted-foreground">
            {[when, item.commune, t.status[item.status] ?? item.status].filter(Boolean).join(" · ")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      {item.phone && <CallLink phone={item.phone} label={t.day.call} />}
    </li>
  );
}

/**
 * « Ma journée » des commerciaux (F-65, lot 2, ADR 0206) : les rendez-vous pris par Manon
 * (ADR 0226), les rendez-vous du jour, puis les relances du jour et celles en retard, avec le
 * bouton Appeler ; rappel des créneaux téléphone. Le jour vient de la vue (heure du serveur).
 */
export function DayScreen() {
  const { data: view } = useQuery(commercialQuery("journee"));
  if (!view) return <PageLoading />;
  const { today, appointments, followUps, camille, challenge, hotCount, unread } = view;
  // Relance d'un jour passé : sa date ; relance du jour : son heure.
  const when = (iso: string) =>
    parisInputValues(iso).date < today
      ? t.day.late(formatDayShort(iso))
      : t.day.at(formatTime(iso));

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <HomeHero
          firstName={view.advisor}
          now={view.now}
          week={view.week}
          monthCents={view.monthCents}
          monthName={formatMonthName(today.slice(0, 7))}
        />

        {!view.commercial ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : !view.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : view.error ? (
          <Alert tone="error">{t.errors.unavailable}</Alert>
        ) : (
          // Refonte « Nette » (ADR 0260) : rendez-vous à gauche, relances et créneaux à droite.
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="flex min-w-0 flex-col gap-6">
              {unread && <AnnouncementCard announcement={unread} />}
              <HomeTodoCards money={view.money} start={view.start} />
              <NextActionCard actions={view.actions} day={today} />
              <TourCard tour={view.tour} />
              {(hotCount > 0 || challenge) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {hotCount > 0 && (
                    <Link
                      href={"/commercial/contacts-chauds" as Route}
                      className="flex items-center gap-3 rounded-card bg-success-soft px-4 py-3.5 text-success"
                    >
                      <Flame aria-hidden="true" className="size-5 shrink-0" />
                      <b className="min-w-0 flex-1 text-[0.90625rem]">
                        {fr.commercialTeam.hot.tab(hotCount)}
                      </b>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                    </Link>
                  )}
                  {challenge && (
                    <Link
                      href={"/commercial/defi" as Route}
                      className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5"
                    >
                      <Flag aria-hidden="true" className="size-5 shrink-0 text-primary-strong" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate text-[0.90625rem]">{challenge.title}</b>
                        <span className="text-[0.78125rem] text-muted-foreground">
                          {challenge.done} {fr.commercialTeam.challenge.of(challenge.target)}
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                    </Link>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Link
                  href={"/commercial/objection" as Route}
                  className="flex items-center gap-3 rounded-card bg-primary-soft px-4 py-3.5 text-primary-strong"
                >
                  <Mic aria-hidden="true" className="size-5 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="text-[0.90625rem]">{fr.commercialCoach.next.objection}</b>
                    <span className="text-[0.78125rem] opacity-85">
                      {fr.commercialCoach.next.objectionHint}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                </Link>
                {view.monday && (
                  <Link
                    href={"/commercial/semaine" as Route}
                    className="flex items-center gap-3 rounded-card bg-success-soft px-4 py-3.5 text-success"
                  >
                    <Sparkles aria-hidden="true" className="size-5 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="text-[0.90625rem]">{fr.commercialCoach.next.week}</b>
                      <span className="text-[0.78125rem] opacity-85">
                        {fr.commercialCoach.next.weekHint}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                  </Link>
                )}
              </div>
              <div id="vos-artisans" className="scroll-mt-20">
                <ArtisanAlerts alerts={view.alerts} advisor={view.advisor} />
              </div>
              {camille.length > 0 && (
                <section aria-labelledby="camille" className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <h2 id="camille" className="text-lg">
                      {t.day.camille.title}
                    </h2>
                    <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
                      {t.day.camille.intro}
                    </p>
                  </div>
                  <ListPanel label={t.day.camille.title}>
                    {camille.map((rdv) => (
                      <li key={rdv.id} className="flex flex-col gap-2 px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-[0.9375rem] font-medium">
                              {[rdv.first_name, rdv.trade, rdv.city].filter(Boolean).join(" · ")}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatDayTime(rdv.starts_at)} ·{" "}
                              {t.day.camille.kinds[rdv.kind] ?? rdv.kind}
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
                      </li>
                    ))}
                  </ListPanel>
                </section>
              )}

              <section aria-labelledby="rendez-vous" className="flex flex-col gap-3">
                <h2 id="rendez-vous" className="text-lg">
                  {t.day.appointments}
                </h2>
                {appointments.length ? (
                  <ListPanel label={t.day.appointments}>
                    {appointments.map((item) => (
                      <DayRow
                        key={item.id}
                        item={item}
                        when={t.day.at(formatTime(item.next_action_at))}
                      />
                    ))}
                  </ListPanel>
                ) : (
                  <EmptyState illustration="documents" className="py-6">
                    {t.day.appointmentsEmpty}
                  </EmptyState>
                )}
              </section>
            </div>
            <div className="flex flex-col gap-6">
              <section aria-labelledby="relances" className="flex flex-col gap-3">
                <h2 id="relances" className="text-lg">
                  {t.day.followUps}
                </h2>
                {followUps.length ? (
                  <ListPanel label={t.day.followUps}>
                    {followUps.map((item) => (
                      <DayRow key={item.id} item={item} when={when(item.next_action_at)} />
                    ))}
                  </ListPanel>
                ) : (
                  <EmptyState illustration="documents" className="py-6">
                    {t.day.followUpsEmpty}
                  </EmptyState>
                )}
              </section>

              <Card className="flex flex-col gap-2 border-0 bg-primary-softer shadow-none">
                <CardTitle icon={<Clock aria-hidden="true" />} title={t.day.phoneTitle} />
                <p className="text-sm text-label">{t.day.phoneText}</p>
              </Card>

              <ButtonLink href={"/commercial/inscrire" as Route} className="self-start">
                {fr.commercialField.prepare.cta}
              </ButtonLink>
              <ButtonLink
                href={"/commercial/prospects?filtre=miens" as Route}
                variant="outline"
                className="self-start"
              >
                {t.day.allProspects}
              </ButtonLink>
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
