"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ObjectionCoach } from "@/components/commercial/coach/objection-coach";
import { PushSettings } from "@/components/commercial/field/push-settings";
import { AnnouncementCard } from "@/components/commercial/team/announcement-card";
import { EmptyState } from "@/components/empty-state";
import { LaunchBoard } from "@/components/launch/launch-board";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialKey, commercialQuery } from "@/lib/commercial/queries";
import { frenchSpacing } from "@/lib/site/typography";
import { parseLaunchView } from "@/lib/launch/board";
import type { AnyRoute } from "@/lib/route";

/**
 * Écrans du groupe « journee » de l'espace commercial, affichés par le navigateur (navigation sans
 * serveur, ADR 0418) : mêmes textes et même mise en page que les anciennes pages du serveur.
 */

/**
 * « Mon planning » des commerciaux (F-66, ADR 0208) : leur tableau de lancement, avec leurs tâches
 * à cocher et, en lecture, les dates clés et tâches partagées. Le filtre (`vue`) est lu dans
 * l'adresse : il ne change que l'affichage.
 */
export function LaunchScreen() {
  const l = fr.commercialLaunch;
  const search = useSearchParams();
  const { data: view } = useQuery(commercialQuery("lancement"));
  if (!view) return <PageLoading />;
  // Comme `searchParams` côté serveur : un paramètre répété n'est pas un filtre connu.
  const vue = search.getAll("vue");
  const plan = view.plan;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{l.title}</h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
            {frenchSpacing(l.intro)}
          </p>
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
            path="/commercial/lancement"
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
          href={"/commercial/outils" as AnyRoute}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {a.back}
        </Link>
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{a.title}</h1>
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
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:gap-7 sm:px-6 sm:py-10 lg:px-10">
        <Link
          href={"/commercial/outils" as AnyRoute}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {o.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{o.title}</h1>
          <p className="text-[0.9375rem] text-label">{o.intro}</p>
        </div>
        {view.active ? (
          <ObjectionCoach code={view.code} />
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
          href={"/commercial/demarrer" as AnyRoute}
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
