"use client";

import { clientHomeFigures, isChantierFinished, type ChantierStatus } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { HeartHandshake, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { AppDownloadModal } from "@/components/app-shell/app-download-modal";
import { ChantierCard, FinishedChantierCard } from "@/components/chantier/chantier-card";
import { ClientTodoList } from "@/components/chantier/client-todo-list";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { MoneyFigures } from "@/components/pro/money-figures";
import { sheetCard } from "@/components/pro/sheet";
import { DraftSearches } from "@/components/project/draft-searches";
import { PendingRequests } from "@/components/project/my-requests";
import { SlotProposals } from "@/components/project/slot-proposals";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientQuery } from "@/lib/client/queries";
import { formatDayShort, formatTime, formatToday } from "@/lib/format";

const t = fr.myChantiers;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

const asMap = (record: Record<string, string>) => new Map(Object.entries(record));

/**
 * « Mes chantiers » (F-12, maquettes « Mes chantiers »), affiché par le navigateur (navigation
 * sans serveur, ADR 0417) : chantiers en cours avec leur avancement, demandes encore sans
 * chantier, chantiers terminés.
 */
export function HomeScreen() {
  const { data } = useQuery(clientQuery("accueil"));
  const [now] = useState(() => new Date());
  const maps = useMemo(
    () =>
      data && {
        photos: asMap(data.photoUrls),
        projectPhotos: asMap(data.projectPhotoUrls),
        avatars: asMap(data.avatars),
        chantierOf: asMap(data.chantierOf),
        cancelled: new Set(data.cancelledByClient),
      },
    [data],
  );
  if (!data || !maps) return <PageLoading />;

  const { chantiers, requests, drafts, todos } = data;
  const active = chantiers.filter((c) => !isChantierFinished(c.status as ChantierStatus));
  const finished = chantiers.filter((c) => isChantierFinished(c.status as ChantierStatus));
  const pending = requests.filter((r) => !r.chantier_id);
  const photoOf = (path: string | null) => (path ? (maps.photos.get(path) ?? null) : null);
  // Chiffres de l'accueil (ADR 0251), mêmes règles que l'application (`clientHomeFigures`).
  const figures = clientHomeFigures(
    chantiers.map((c) => ({ ...c, status: c.status as ChantierStatus })),
    now,
  );

  const inProgress = (
    <>
      <ClientTodoList todos={todos} hasActive={active.length > 0} />
      <section aria-labelledby="en-cours" className="flex flex-col gap-4">
        <h2 id="en-cours" className="text-lg font-medium">
          {t.inProgress}
        </h2>
        {active.length === 0 ? (
          <EmptyState illustration="chantiers" className="py-8">
            {t.noActive}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-5">
            {active.map((c) => (
              <li key={c.chantier_id}>
                <ChantierCard
                  c={c}
                  photoUrl={photoOf(c.photo_path)}
                  avatarUrl={maps.avatars.get(c.artisan_id) ?? null}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      {pending.length > 0 && (
        <section aria-labelledby="demandes" className="flex flex-col gap-4">
          <h2 id="demandes" className="text-lg font-medium">
            {t.pending}
          </h2>
          <PendingRequests
            rows={requests}
            photoUrls={maps.projectPhotos}
            avatarUrls={maps.avatars}
            now={now}
            cancelledByClient={maps.cancelled}
            chantierOf={maps.chantierOf}
          />
        </section>
      )}
      {drafts.length > 0 && <DraftSearches drafts={drafts} />}
    </>
  );
  const done = (
    <section aria-labelledby="termines" className="flex flex-col gap-4">
      <h2 id="termines" className="text-lg font-medium">
        {t.finished}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {finished.map((c) => (
          <li key={c.chantier_id}>
            <FinishedChantierCard c={c} photoUrl={photoOf(c.photo_path)} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <main className="bg-background">
      {data.appDownload && (
        <AppDownloadModal
          qr={data.appDownload.qr}
          appStoreUrl={data.appDownload.appStoreUrl}
          playStoreUrl={data.appDownload.playStoreUrl}
        />
      )}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-muted-foreground">{formatToday(now)}</span>
            <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
            <p className="text-[0.9375rem] text-label sm:text-base">
              {todos.length > 0 ? t.toDoCount(todos.length) : t.subtitle}
            </p>
          </div>
          <ButtonLink href="/mon-espace/nouvelle-demande" size="md" block={false}>
            {t.start}
            <Search aria-hidden="true" className="size-4" />
          </ButtonLink>
        </div>
        {chantiers.length > 0 && (
          <MoneyFigures
            label={t.figuresLabel}
            dense
            cells={[
              {
                label: t.figActive,
                short: t.figActiveShort,
                value: String(figures.active),
                hint: figures.toSign > 0 ? t.countToSign(figures.toSign) : t.figActiveHint,
              },
              {
                label: t.figToDo,
                short: t.figToDoShort,
                value: String(todos.length),
                tone: todos.length > 0 ? "danger" : undefined,
                phoneOnly: true,
              },
              {
                label: t.figNext,
                short: t.figNextShort,
                value: figures.next ? formatDayShort(figures.next.at) : "—",
                hint: figures.next
                  ? t.figNextHint(figures.next.artisan, formatTime(figures.next.at))
                  : t.figNextNone,
              },
              {
                label: t.figPaid,
                value: euros.format(figures.paidCents / 100),
                hint: t.figPaidHint,
                desktopOnly: true,
              },
            ]}
          />
        )}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <SlotProposals proposals={data.proposals} />
            {chantiers.length === 0 && requests.length === 0 ? (
              <>
                <EmptyState illustration="demandes" title={fr.myRequests.empty} className="py-14">
                  {fr.myRequests.emptyHint}
                </EmptyState>
                {drafts.length > 0 && <DraftSearches drafts={drafts} />}
              </>
            ) : (
              // Une seule page, sur ordinateur comme sur téléphone et dans l'application (maquette
              // « Mes chantiers - Mobile ») : en cours, demandes, recherches, puis terminés s'il y en a.
              <>
                {inProgress}
                {finished.length > 0 && done}
              </>
            )}
          </div>
          <aside className="flex flex-col gap-4">
            <section aria-labelledby="paiements-proteges" className={sheetCard}>
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[0.625rem] bg-success-soft text-success">
                  <ShieldCheck aria-hidden="true" className="size-[1.125rem]" />
                </span>
                <h2 id="paiements-proteges" className="font-sans text-base font-semibold">
                  {t.protectedTitle}
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-label">{t.protectedText}</p>
            </section>
            {/* « Invitez votre artisan de confiance » (ADR 0162). */}
            <section aria-labelledby="inviter" className={sheetCard}>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[0.625rem] bg-primary-soft text-primary-strong">
                  <HeartHandshake aria-hidden="true" className="size-5" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <h2 id="inviter" className="font-medium">
                    {fr.inviteArtisan.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">{fr.inviteArtisan.cardText}</p>
                </div>
              </div>
              <ButtonLink
                href="/mon-espace/inviter-un-artisan"
                variant="secondary"
                size="md"
                className="self-start"
              >
                {fr.inviteArtisan.cardAction}
              </ButtonLink>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
