"use client";

import { tourSummary, type TourOutcome, sireneDisplayName } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, DoorClosed, Map as MapIcon, Phone, QrCode } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { TourMap } from "@/components/commercial/field/tour-map";
import { TourPlanner } from "@/components/commercial/field/tour-planner";
import { PageLoading } from "@/components/page-loading";
import { Alert, ButtonLink } from "@/components/ui";
import { Head, Page } from "@/components/commercial/v3/kit";
import { TerrainNav } from "@/components/commercial/v3/terrain-nav";
import { RealObject } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { commercialKey, commercialQuery } from "@/lib/commercial/queries";
import type { CommercialViews } from "@/lib/commercial/views";
import { formatDay, formatDayFull, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/**
 * Écrans de la tournée (F-194, ADR 0394), affichés par le navigateur (navigation sans serveur,
 * ADR 0418) : mêmes textes et même mise en page que les anciennes pages du serveur.
 */

const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

/**
 * « Ma tournée » : la tournée en cours, arrêt par arrêt ; sinon, la préparation d'une nouvelle
 * tournée et les dernières tournées (vers leur bilan).
 */
export function TourScreen() {
  const t = fr.commercialField.tour;
  const { data: view } = useQuery(commercialQuery("tournee"));
  if (!view) return <PageLoading />;

  if (view.kind === "closed") {
    return (
      <main className="bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
          <Alert tone={view.commercial ? "error" : "info"}>
            {view.commercial ? fr.commercialSpace.suspended : fr.commercialSpace.missing}
          </Alert>
        </div>
      </main>
    );
  }

  // Une tournée déjà commencée se reprend dans « En tournée ».
  if (view.kind === "tour") {
    const sum = tourSummary(view.tour.stops.map((s) => s.outcome));
    return (
      <Page>
        <Head title={fr.advisor.field.title} />
        <TerrainNav active="tour" />
        <div className="card pad grp">
          <RealObject name="carte_routiere" className="size-20" />
          <h2>{t.title}</h2>
          <p className="muted">{fr.commercialField.stop.counts(sum.seen, sum.interested)}</p>
          <ButtonLink href={"/commercial/en-tournee" as AnyRoute} size="lg">
            {fr.advisor.home.resume}
          </ButtonLink>
        </div>
      </Page>
    );
  }

  const { recent } = view;
  return (
    <Page>
      <Head title={fr.advisor.field.title} />
      <TerrainNav active="tour" />
      <div className="flex items-center gap-5 sm:gap-7">
        <RealObject name="carte_routiere" className="size-20 sm:size-28" />
        <div className="flex min-w-0 max-w-3xl flex-1 flex-col gap-1">
          <h2 className="text-xl sm:text-2xl">{t.title}</h2>
          <p className="text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
      </div>
      <TourPlanner starts={view.starts} />
      {recent.length > 0 && (
        <section aria-labelledby="dernieres-tournees" className="flex flex-col gap-3">
          <h2 id="dernieres-tournees" className="text-lg">
            {t.recent}
          </h2>
          <ul className="overflow-hidden rounded-card border border-border bg-surface">
            {recent.map((r) => {
              const outcomes = (r.commercial_tour_stops ?? []).map(
                (s) => s.outcome as TourOutcome | null,
              );
              const sum = tourSummary(outcomes);
              return (
                <li key={r.id} className="border-t border-border first:border-t-0">
                  <Link
                    href={`/commercial/tournee/${r.id}` as AnyRoute}
                    className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm hover:bg-background"
                  >
                    <span className="flex-1">
                      {t.recentRow(formatDay(r.created_at), sum.stops, sum.interested)}
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Page>
  );
}

/**
 * Bilan d'une tournée : arrêts, vus, intéressés, inscriptions avec le code pendant la tournée,
 * primes en jeu et ce qui est déjà rangé. Pour le conseiller seul : pas un rapport. Tournée encore
 * en cours : retour à « Ma tournée », après relecture si la vue date d'avant l'ouverture.
 */
export function TourSummaryScreen({ params }: ScreenProps) {
  const t = fr.commercialField.summary;
  const id = params.id ?? "";
  const [openedAt] = useState(() => Date.now());
  const {
    data: view,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    ...commercialQuery("tournee-bilan", id),
    refetchOnWindowFocus: false,
  });
  const oldRedirect = view?.kind === "redirect" && dataUpdatedAt < openedAt;
  useEffect(() => {
    if (oldRedirect) void refetch();
  }, [oldRedirect, refetch]);
  const to = view?.kind === "redirect" && !oldRedirect ? view.to : null;
  useEffect(() => {
    if (to) window.history.replaceState(null, "", to);
  }, [to]);
  // Tournée terminée (fin de tournée : page du serveur sans vue en cache, donc sans marquer les
  // autres à relire) : « Ma tournée » gardée en cache la montrerait encore en cours.
  const queryClient = useQueryClient();
  const ended = view?.kind === "tour" ? view.tour.id : null;
  useEffect(() => {
    if (!ended) return;
    const key = commercialKey("tournee");
    const current = queryClient.getQueryData<CommercialViews["tournee"]>(key);
    if (current?.kind === "tour" && current.tour.id === ended) {
      queryClient.removeQueries({ queryKey: key, exact: true });
    }
  }, [ended, queryClient]);
  if (!view || view.kind === "redirect") return <PageLoading />;
  if (view.kind === "absent") notFound();

  const { tour } = view;
  const sum = tourSummary(tour.stops.map((s) => s.outcome));
  const prime = tour.prime_validation_centimes ?? 0;
  const funnel = [
    { label: t.funnel.stops, value: sum.stops, tone: "bg-foreground" },
    { label: t.funnel.seen, value: sum.seen, tone: "bg-primary" },
    { label: t.funnel.interested, value: sum.interested, tone: "bg-success" },
    { label: t.funnel.signups, value: tour.inscriptions, tone: "bg-success" },
  ];
  const max = Math.max(1, sum.stops);
  const callBacks = tour.stops
    .filter((s) => s.outcome === "a_rappeler")
    .map((s) => sireneDisplayName(s.nom));
  const points = tour.stops
    .filter((s) => s.lat !== null && s.lng !== null)
    .map((s) => ({ lat: s.lat as number, lng: s.lng as number }));

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6 sm:py-10">
        <Link
          href={"/commercial/tournee" as AnyRoute}
          className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {fr.commercialField.tour.title}
        </Link>
        <p className="mt-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
          {t.when(formatDayFull(tour.created_at))}
          {tour.ended_at ? ` · ${formatTime(tour.created_at)} – ${formatTime(tour.ended_at)}` : ""}
        </p>
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title(view.firstName)}</h1>
        <section
          aria-label={t.funnelLabel}
          className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-4"
        >
          {funnel.map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <span className="w-28 text-sm text-label">{row.label}</span>
              <span className="h-6 flex-1 overflow-hidden rounded-input bg-border/60">
                <span
                  className={`flex h-full min-w-7 items-center justify-end rounded-input pr-2 text-xs font-bold text-white ${row.tone}`}
                  style={{ width: `${(row.value / max) * 100}%` }}
                >
                  {row.value}
                </span>
              </span>
            </div>
          ))}
        </section>
        {tour.inscriptions > 0 && prime > 0 && (
          <section className="flex items-center gap-4 rounded-card bg-surface p-4 shadow-card">
            <RealObject name="recu" className="size-16" />
            <span className="flex flex-col">
              <span className="text-lg font-semibold">
                {t.atStake(euros(tour.inscriptions * prime))}
              </span>
              <span className="text-[0.8125rem] text-label">
                {t.atStakeText(tour.inscriptions, euros(prime))}
              </span>
            </span>
          </section>
        )}
        <section className="overflow-hidden rounded-card border border-border bg-surface">
          <h2 className="px-4 pt-3.5 pb-1.5 text-[1.0625rem] font-semibold">{t.sorted}</h2>
          <ul>
            {callBacks.length > 0 && (
              <li className="flex items-start gap-3 border-t border-border px-4 py-3 text-sm">
                <Phone aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-semibold">{t.callBacks(callBacks.length)}</span>
                  <span className="text-muted-foreground">{callBacks.join(", ")}</span>
                </span>
              </li>
            )}
            {sum.absents > 0 && (
              <li className="flex items-start gap-3 border-t border-border px-4 py-3 text-sm">
                <DoorClosed aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span className="font-semibold">{t.absents(sum.absents)}</span>
              </li>
            )}
            <li className="flex items-start gap-3 border-t border-border px-4 py-3 text-sm">
              <QrCode aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="flex flex-col">
                <span className="font-semibold">{t.signups(tour.inscriptions)}</span>
                <span className="text-muted-foreground">{t.signupsHint}</span>
              </span>
            </li>
          </ul>
        </section>
        {points.length > 0 && (
          <TourMap stops={points} done={tour.stops.map((s) => s.outcome !== null)} height="h-56" />
        )}
        <ButtonLink href={"/commercial/tournee" as AnyRoute} size="lg">
          <MapIcon aria-hidden="true" className="size-4" />
          {t.next}
        </ButtonLink>
        <p className="text-sm text-muted-foreground">{t.private}</p>
      </div>
    </main>
  );
}
