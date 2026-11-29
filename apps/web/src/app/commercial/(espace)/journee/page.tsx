import { parisLocalToDate, sortCommercialAlerts, type CommercialAlertKind } from "@menao/core";
import { ChevronRight, Clock, Flag, Flame, Mail, MapPin, Mic, Sparkles } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { CancelAppointmentForm } from "@/components/commercial/cancel-appointment-form";
import { NextActionCard } from "@/components/commercial/coach/next-action";
import {
  AnnouncementCard,
  type Announcement,
} from "@/components/commercial/team/announcement-card";
import { ArtisanAlerts, type ArtisanAlert } from "@/components/commercial/field/artisan-alerts";
import { CallLink } from "@/components/commercial/prospect-forms";
import { EmptyState } from "@/components/empty-state";
import { ListPanel } from "@/components/list-kit";
import { Alert, ButtonLink, Card, CardTitle } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { shownActions } from "@/lib/commercial/coach";
import { parseChallenge } from "@/lib/commercial/team";
import { getCommercialSpace } from "@/lib/commercial/space";
import {
  formatDayFull,
  formatDayShort,
  formatDayTime,
  formatTime,
  parisInputValues,
} from "@/lib/format";

const t = fr.commercialProspects;

export const metadata: Metadata = { title: `${t.day.title} — MENAO`, robots: { index: false } };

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
 * bouton Appeler ; rappel des créneaux téléphone.
 */
export default async function CommercialDayPage() {
  const space = await getCommercialSpace();
  const now = new Date().toISOString();
  const today = parisInputValues(now).date;
  // Trois lectures en parallèle (ADR 0396) : la journée, les rendez-vous de Manon (à partir
  // d'aujourd'hui, heure de Paris) et « Vos artisans ».
  const [
    { data, error },
    { data: camille },
    { data: alertRows },
    { data: announcements },
    { data: hotRows },
    { data: challengeData },
  ] = space.active
    ? await Promise.all([
        space.supabase.rpc("commercial_day"),
        space.supabase
          .from("commercial_appointments")
          .select("id, starts_at, kind, first_name, phone, email, address, city, trade, reason")
          .eq("status", "prevu")
          .gte("starts_at", parisLocalToDate(today, "00:00").toISOString())
          .order("starts_at")
          .limit(30),
        space.supabase.rpc("commercial_artisan_alerts"),
        // Équipe (ADR 0399) : annonces, contacts chauds, défi.
        space.supabase.rpc("commercial_announcements"),
        space.supabase.rpc("commercial_hot_contacts"),
        space.supabase.rpc("commercial_current_challenge"),
      ])
    : [
        { data: null, error: null },
        { data: null },
        { data: null },
        { data: null },
        { data: null },
        { data: null },
      ];
  const items = data ?? [];
  const alerts: ArtisanAlert[] = sortCommercialAlerts(
    (alertRows ?? [])
      .filter((r) => ["fin_essai", "bloque", "lien"].includes(r.kind))
      .map((r) => ({
        kind: r.kind as CommercialAlertKind,
        subject: r.subject,
        entreprise: r.entreprise ?? "—",
        first_name: r.first_name,
        phone: r.phone,
        at: r.at,
        steps: r.steps ?? [],
      })),
  );
  const unread = ((announcements ?? []) as Announcement[]).find((a) => !a.read) ?? null;
  const hotCount = (hotRows ?? []).filter((r) => r.state !== "reserve_secteur").length;
  const challenge = parseChallenge(challengeData);
  // Prochaine meilleure action (ADR 0398) : règles du cœur, sans IA.
  const actions = shownActions(alerts, items, today);
  // Bilan du lundi : proposé le lundi et le mardi (jour de Paris).
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = weekday === 1 || weekday === 2;
  const appointments = items.filter((i) => i.kind === "rdv");
  const followUps = items.filter((i) => i.kind !== "rdv");
  // Relance d'un jour passé : sa date ; relance du jour : son heure.
  const when = (iso: string) =>
    parisInputValues(iso).date < today
      ? t.day.late(formatDayShort(iso))
      : t.day.at(formatTime(iso));

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.day.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
            {t.day.intro(formatDayFull(now))}
          </p>
        </div>

        {!space.commercial ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : !space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : error ? (
          <Alert tone="error">{t.errors.unavailable}</Alert>
        ) : (
          // Refonte « Nette » (ADR 0260) : rendez-vous à gauche, relances et créneaux à droite.
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="flex min-w-0 flex-col gap-6">
              {unread && <AnnouncementCard announcement={unread} />}
              <NextActionCard actions={actions} day={today} />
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
                {monday && (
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
                <ArtisanAlerts alerts={alerts} advisor={space.account.firstName ?? ""} />
              </div>
              {camille && camille.length > 0 && (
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
