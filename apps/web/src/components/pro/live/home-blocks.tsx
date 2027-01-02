"use client";

import { STAGE_COLORS } from "@menao/ui-tokens";
import {
  type MonitoredDocumentType,
  type MonthAgainstPrevious,
  readyWaiting,
  type TodoItem,
} from "@menao/core";
import { Award, Camera, Check, ChevronRight, FileWarning } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { DayLeaf } from "@/components/objects/objects";
import { callAgentReady } from "@/components/pro/agent/agent";
import { useBoard, useReadyPile } from "@/components/pro/agent/use-board";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import {
  AllDone,
  TodoObject,
  callsLine,
  todoLine,
  type TodoLine,
} from "@/components/pro/todo-list";
import { fr } from "@/i18n/fr";
import type {
  DashboardAppointment,
  DashboardDayItem,
  DashboardWork,
} from "@/lib/artisan/dashboard-data";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { formatDay, formatDayMonthAbbr, formatDayRelative, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { ResponseRing, Thumb } from "./live-kit";

/**
 * Blocs de l'accueil de l'espace artisan (F-454, ADR 0616) : ce qu'il y a à faire, la journée, le
 * mois, puis le reste en lignes. Aucune règle ici : tout vient de dashboardModel.
 */

const t = fr.proLive.home;
const tb = fr.pro.agent.board;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const card = "min-w-0 overflow-hidden rounded-card border border-border bg-surface shadow-card";
const focusRing = "focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
const row =
  "flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-6";
const quiet = `rounded-md text-[0.9375rem] font-semibold text-ink hover:underline ${focusRing}`;
const chevron = (
  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-subtle-foreground" />
);

/** Au-delà, « Tout voir » déplie la suite. */
const TODO_SHOWN = 4;

/** Dates de la demande pour l'anneau, et ce qu'il faut en savoir en une ligne. */
export type TodoRequest = {
  createdAt: string;
  expiresAt: string;
  km: number | null;
  detail: string;
};

/**
 * « À faire maintenant » : la plus pressée en grand avec son bouton, les autres en lignes. Un seul
 * bouton bleu sur la page. Les appels pris par la secrétaire et pas encore traités y sont aussi, en
 * tête s'il y a une urgence.
 */
export function TodoCard({
  items,
  calls,
  base,
  requests,
  clients,
  now,
}: {
  items: TodoItem[];
  calls: { count: number; urgent: number };
  base: string;
  /** Par demande. */
  requests: Record<string, TodoRequest>;
  /** Client et ville, par chantier. */
  clients: Record<string, string>;
  now: Date;
}) {
  const { name } = useAssistant();
  const [all, setAll] = useState(false);
  // Ce que l'assistante a déjà préparé (F-483) : la bande au-dessus de la liste.
  const ready = useBoard()?.pretes ?? [];
  // Et ce que son dernier appel laisse à valider (F-510).
  const prepared = ready.length + readyWaiting(useReadyPile()).length;
  const preparedFor = (item: TodoItem | undefined) => {
    const p =
      item &&
      ready.find((r) =>
        item.kind === "demande"
          ? r.demande === item.id
          : "chantierId" in item && !!r.chantier && r.chantier === item.chantierId,
      );
    return p ? tb.rowReady[p.geste] : undefined;
  };
  const lines: { l: TodoLine; item?: TodoItem }[] = items.map((item) => ({
    l: todoLine(item, base),
    item,
  }));
  if (calls.count > 0) {
    lines.splice(calls.urgent > 0 ? 0 : Math.min(1, lines.length), 0, {
      l: callsLine(calls, base, name),
    });
  }
  const band = prepared > 0 && (
    <div className="mn-bande">
      <AssistantFace />
      <span className="min-w-0 flex-1">
        <b>{tb.ready(prepared)}</b>
        <span className="t">
          <span className="lg">{tb.readyLead(prepared)}</span>
          {tb.readyTime}
        </span>
      </span>
      <button type="button" onClick={() => callAgentReady()} className={focusRing}>
        {tb.seeAll}
      </button>
    </div>
  );
  if (lines.length === 0) {
    if (!band) return <AllDone />;
    return <div className={`overflow-hidden ${card}`}>{band}</div>;
  }
  return (
    <section aria-labelledby="todo-title" className={`@container/todo ${card}`}>
      <div className="flex items-center gap-3 px-4 pt-4.5 pb-3.5 sm:px-6 sm:pt-5">
        <h2 id="todo-title" className="text-[1.3125rem] leading-tight">
          {t.todoTitle}
        </h2>
        <span
          aria-hidden="true"
          className="grid h-6 min-w-6 place-items-center rounded-pill bg-ink px-1.5 text-[0.8125rem] font-bold text-surface tabular-nums"
        >
          {lines.length}
        </span>
        {lines.length > TODO_SHOWN && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className={`ml-auto ${quiet}`}
          >
            {all ? t.seeLess : band ? t.seeWhole : t.seeAll}
          </button>
        )}
      </div>
      {band}
      <ul>
        {(all ? lines : lines.slice(0, TODO_SHOWN)).map(({ l, item }, index) => {
          const request = item?.kind === "demande" ? requests[item.id] : undefined;
          const detail =
            request?.detail ??
            (item?.kind === "devis" ? clients[item.chantierId] : undefined) ??
            // Le titre des travaux est déjà en gras : il ne reste que le lieu.
            (item && "place" in item ? item.place : l.detail);
          const label = [l.title, l.detail, l.accessoryLabel ?? l.accessory]
            .filter(Boolean)
            .join(", ");
          const action =
            item?.kind === "demande"
              ? t.seeRequest
              : item?.kind === "rdv"
                ? t.openChantier
                : l.accessory;
          // Le genre au-dessus, la chose à faire en gras : « Devis à envoyer », « Cuisine : évier ».
          const kind = l.subject ? l.title : null;
          const title = l.subject ?? l.title;
          const done = preparedFor(item);
          const prepared = done && (
            <span className="mn-pret">
              <Check aria-hidden="true" strokeWidth={2.6} />
              {done}
            </span>
          );
          const ring = request && (
            <ResponseRing
              createdAt={request.createdAt}
              expiresAt={request.expiresAt}
              now={now}
              size={index === 0 ? 54 : 46}
            />
          );
          return (
            <li key={l.key} className="border-t border-border first:border-t-0">
              {index === 0 ? (
                <Link
                  href={l.href as AnyRoute}
                  aria-label={label}
                  className="group grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-4 bg-[#f1f4fe] px-4 py-5 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none focus-visible:ring-inset sm:gap-x-5 sm:px-6 @2xl/todo:grid-cols-[4.75rem_minmax(0,1fr)_auto_auto]"
                >
                  <TodoObject line={l} className="size-[3.75rem] @2xl/todo:size-[4.75rem]" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    {kind && (
                      <span className="text-[0.9375rem] font-semibold text-ink">
                        {kind}
                        {request?.km ? (
                          <span className="@max-2xl/todo:hidden"> · {t.near(request.km)}</span>
                        ) : null}
                      </span>
                    )}
                    <span className="line-clamp-3 text-lg leading-snug font-bold text-pretty sm:text-[1.3125rem]">
                      {title}
                    </span>
                    {detail && (
                      <span className="text-[0.9375rem] text-muted-foreground">{detail}</span>
                    )}
                    {prepared}
                  </span>
                  <span>{ring}</span>
                  <span className="col-span-3 inline-flex min-h-12 items-center justify-center rounded-pill bg-primary px-6 font-semibold whitespace-nowrap text-primary-foreground group-hover:bg-primary-hover @2xl/todo:col-span-1 @2xl/todo:min-h-11">
                    {action}
                  </span>
                </Link>
              ) : (
                <Link href={l.href as AnyRoute} aria-label={label} className={`group ${row}`}>
                  <TodoObject line={l} className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    {kind && <span className="text-sm text-muted-foreground">{kind}</span>}
                    <span className="line-clamp-2 leading-snug font-semibold text-pretty">
                      {title}
                    </span>
                    {detail && (
                      <span
                        className={`line-clamp-2 text-sm text-muted-foreground ${kind ? "@max-md/todo:hidden" : ""}`}
                      >
                        {detail}
                      </span>
                    )}
                    {prepared}
                  </span>
                  {ring}
                  <span className="hidden min-h-10 items-center rounded-pill border border-border-strong bg-surface px-4.5 text-[0.9375rem] font-semibold whitespace-nowrap group-hover:border-primary/50 @md/todo:inline-flex">
                    {action}
                  </span>
                  <span className="@md/todo:hidden">{chevron}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const PHOTO = "size-full object-cover";

/** Le chantier du jour : sa photo, où il en est, et l'appareil photo à portée de main. */
function DayWork({
  work,
  start,
  base,
}: {
  work: DashboardWork;
  /** Heure du premier passage. */
  start: string | undefined;
  base: string;
}) {
  const href = `${base}/chantiers/${work.chantierId}`;
  const stage = work.stage && fr.proLive.stages[work.stage];
  const state = [stage, work.workDay && t.workDay(work.workDay.index, work.workDay.count)]
    .filter(Boolean)
    .join(" · ");
  const color = work.stage ? STAGE_COLORS[work.stage].fg : undefined;
  return (
    <div className="flex items-center gap-4 px-4 pb-4.5 sm:px-5 @4xl:flex-col @4xl:items-stretch @4xl:gap-3.5 @4xl:pb-5">
      <span className="relative size-[4.5rem] shrink-0 overflow-hidden rounded-2xl @4xl:-mx-1.5 @4xl:h-[9.5rem] @4xl:w-auto">
        <Thumb
          url={work.photoUrl}
          trade={work.tradeCode}
          seed={work.chantierId}
          className={PHOTO}
        />
        {state && (
          <span
            style={{ color }}
            className="absolute top-3 left-3 rounded-lg bg-surface px-2.5 py-1 text-[0.8125rem] font-bold @max-4xl:hidden"
          >
            {state}
          </span>
        )}
      </span>
      <Link
        href={href as AnyRoute}
        className={`flex min-w-0 flex-1 flex-col rounded-md @4xl:flex-none ${focusRing}`}
      >
        {state && (
          <span style={{ color }} className="text-[0.9375rem] font-semibold @4xl:hidden">
            {state}
          </span>
        )}
        <span className="line-clamp-2 leading-snug font-semibold text-pretty @4xl:text-[1.0625rem]">
          {work.title}
        </span>
        <span className="text-sm text-muted-foreground">
          {start && <span className="@max-4xl:hidden">{t.from(formatTime(start))} · </span>}
          {[work.client, work.place].filter(Boolean).join(", ")}
        </span>
      </Link>
      <Link
        href={`${href}#journal` as AnyRoute}
        aria-label={t.addPhoto}
        className={`flex shrink-0 items-center justify-center gap-2 rounded-pill bg-primary-soft font-semibold text-ink hover:brightness-95 @max-4xl:size-[3.25rem] @4xl:min-h-10 @4xl:text-[0.9375rem] ${focusRing}`}
      >
        <Camera aria-hidden="true" className="size-5" />
        <span className="@max-4xl:hidden">{t.addPhoto}</span>
      </Link>
    </div>
  );
}

/** « Votre journée » : le chantier du jour, le reste de la journée, puis les prochains rendez-vous. */
export function TodayCard({
  work,
  items,
  currentId,
  appointments,
  now,
  base,
  agendaHref,
  weather = null,
}: {
  work: DashboardWork | null;
  items: DashboardDayItem[];
  currentId: string | null;
  /** Jours suivants. */
  appointments: DashboardAppointment[];
  now: Date;
  base: string;
  agendaHref: string | null;
  /** Le temps du jour (F-487) ; rien dans les exemples. */
  weather?: ReactNode;
}) {
  const isWork = (i: DashboardDayItem) =>
    i.chantierId === work?.chantierId && (i.kind === "chantier" || i.kind === "demarrage");
  const rest = work ? items.filter((i) => !isWork(i)) : items;
  const first = (label: string | null, time: string) => (
    <span className="flex w-[3.75rem] shrink-0 flex-col leading-tight">
      {label && <span className="text-[0.8125rem] text-muted-foreground">{label}</span>}
      <span className="font-semibold tabular-nums">{time}</span>
    </span>
  );
  return (
    <section aria-labelledby="journee" className={card}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4.5 pb-3.5 sm:px-5 sm:pt-5">
        <h2 id="journee" className="text-[1.3125rem] leading-tight">
          {t.dayTitle}
        </h2>
        {agendaHref && (
          <Link href={agendaHref as AnyRoute} className={quiet}>
            {t.agenda}
          </Link>
        )}
      </div>
      {weather && <div className="px-4 pb-3.5 sm:px-5">{weather}</div>}
      {work && <DayWork work={work} start={items.find(isWork)?.start} base={base} />}
      {items.length === 0 && !work && (
        <div className="flex items-center gap-4 px-4 pb-4.5 sm:px-5">
          <DayLeaf iso={now.toISOString()} className="w-12" />
          <p className="text-[0.9375rem] text-muted-foreground">{t.emptyDay}</p>
        </div>
      )}
      <ul>
        {rest.map((item) => {
          const current = item.id === currentId && Date.parse(item.start) <= now.getTime();
          const done =
            !current && Date.parse(item.start) + item.durationMinutes * 60_000 <= now.getTime();
          const href = item.chantierId
            ? `${base}/chantiers/${item.chantierId}`
            : item.requestId
              ? `${base}/demandes/${item.requestId}`
              : null;
          const body = (
            <>
              {first(current ? t.now : null, formatTime(item.start))}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 leading-snug font-semibold text-pretty">
                  {item.title ?? t.kinds[item.kind]}
                </span>
                <span className="truncate text-sm text-muted-foreground">
                  {[item.title && t.kinds[item.kind], item.place].filter(Boolean).join(" · ")}
                </span>
              </span>
              {href && chevron}
            </>
          );
          return (
            <li key={item.id} className={`border-t border-border ${done ? "opacity-55" : ""}`}>
              {href ? (
                <Link href={href as AnyRoute} className={`${row} sm:px-5`}>
                  {body}
                </Link>
              ) : (
                <div className="flex items-center gap-4 px-4 py-3.5 sm:px-5">{body}</div>
              )}
            </li>
          );
        })}
        {appointments.map((a) => (
          <li key={`${a.kind}-${a.chantierId}`} className="border-t border-border">
            <Link
              href={`${base}/chantiers/${a.chantierId}` as AnyRoute}
              className={`${row} sm:px-5`}
            >
              {first(
                formatDayRelative(a.startsAt, t.relativeDay, formatDayMonthAbbr, now),
                formatTime(a.startsAt),
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 leading-snug font-semibold text-pretty">
                  {a.client ? t.appointmentAt[a.kind](a.client) : a.title}
                </span>
                <span className="truncate text-sm text-muted-foreground max-sm:hidden">
                  {a.client ? a.place : [t.kinds[a.kind], a.place].filter(Boolean).join(" · ")}
                </span>
              </span>
              {chevron}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le graphique des derniers mois, sans texte : la page Argent a le détail. */
function MiniBars({
  bars,
  className,
}: {
  bars: readonly { month: string; cents: number; current: boolean }[];
  className: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.cents));
  return (
    <span aria-hidden="true" className={`flex items-end gap-1.5 @4xl:gap-2 ${className}`}>
      {bars.map((b) => (
        <span
          key={b.month}
          className={`w-2.5 rounded-t-[0.25rem] rounded-b-[0.125rem] 2xl:w-3.5 ${b.current ? "bg-primary" : "bg-primary-soft"}`}
          style={{ height: `${Math.max(6, (100 * b.cents) / max)}%` }}
        />
      ))}
    </span>
  );
}

/** « Ce mois-ci » : l'encaissé, où il en est, ce qui vient. Sur téléphone, une ligne vers Argent. */
export function MonthCard({
  month,
  upcomingCents,
  toCollectCents,
  moneyHref,
}: {
  month: {
    month: string;
    cents: number;
    previousMonth: string;
    against: MonthAgainstPrevious;
    bars: { month: string; cents: number; current: boolean }[];
  };
  upcomingCents: number;
  toCollectCents: number;
  /** Lien vers Argent ; aucun dans les exemples. */
  moneyHref: string | null;
}) {
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
    new Date(`${month.month}-15T12:00:00Z`),
  );
  const title = (
    <h2 id="ce-mois" className="text-[1.3125rem] leading-tight @max-4xl:sr-only">
      {t.monthTitle}
    </h2>
  );
  const against = month.against && (
    <span
      className={`text-sm font-semibold ${month.against.kind === "depasse" ? "text-success" : "text-label"}`}
    >
      {month.against.kind === "depasse"
        ? t.against.depasse(month.previousMonth)
        : t.against.en_cours(month.against.percent, month.previousMonth)}
    </span>
  );
  const side = (label: string, cents: number) => (
    <span className="flex flex-col @max-4xl:hidden">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="font-display text-2xl font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">
        {roundEuros.format(Math.round(cents / 100))}
      </span>
    </span>
  );
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-wrap items-end gap-x-6 gap-y-4 2xl:gap-x-10">
        <span className="flex min-w-0 flex-col">
          <span className="text-sm text-muted-foreground">{t.collectedIn(monthName)}</span>
          <span className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums @4xl:text-[2.125rem]">
            {euros.format(month.cents / 100)}
          </span>
          {against}
        </span>
        {side(t.upcoming, upcomingCents)}
        {side(t.toCollect, toCollectCents)}
      </span>
      {/* Un seul mois encaissé : une barre isolée ne dit rien. */}
      {month.bars.filter((b) => b.cents > 0).length > 1 && (
        <MiniBars bars={month.bars} className="h-12 shrink-0 max-[360px]:hidden @4xl:h-[4.75rem]" />
      )}
    </>
  );
  return (
    <section aria-labelledby="ce-mois" className={card}>
      <div className="hidden items-center justify-between gap-3 px-6 pt-5 pb-3 @4xl:flex">
        {title}
        {moneyHref && (
          <Link href={moneyHref as AnyRoute} className={`inline-flex items-center gap-1 ${quiet}`}>
            {t.money}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {moneyHref ? (
        <Link href={moneyHref as AnyRoute} className={`${row} @4xl:pb-5.5`}>
          {body}
          <span className="@4xl:hidden">{chevron}</span>
        </Link>
      ) : (
        <div className="flex items-center gap-4 px-4 py-3.5 sm:px-6 @4xl:pb-5.5">{body}</div>
      )}
    </section>
  );
}

/** Le reste, en lignes : documents qui expirent, avis à lire, photo de profil, niveau. */
export function WatchGroup({
  renewals,
  grade,
  review,
  missingPhoto,
}: {
  renewals: { type: MonitoredDocumentType; dateFin: string; daysLeft: number }[];
  grade: {
    xp: number;
    nextXp: number | null;
    newBadge: boolean;
    reward: { points: number } | null;
  } | null;
  review: { id: string; authorName: string; score: number; comment: string } | null;
  missingPhoto: boolean;
}) {
  return (
    <FoldGroup label={t.watchTitle}>
      {renewals.map((r) => (
        <FoldRow
          key={r.type}
          visual={
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
              <FileWarning aria-hidden="true" className="size-5" />
            </span>
          }
          title={t.documentAlert(
            t.documentNames[r.type as keyof typeof t.documentNames] ?? r.type,
            r.daysLeft,
          )}
          detail={t.documentAlertText(formatDay(r.dateFin), r.daysLeft < 0)}
          href={settingsHref("documents")}
        />
      ))}
      {review && (
        <FoldRow
          visual={
            <span
              aria-label={t.reviewScore(review.score)}
              role="img"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-success-soft font-bold text-success tabular-nums"
            >
              {review.score}
            </span>
          }
          title={t.review(review.authorName)}
          detail={review.comment ? `« ${review.comment} »` : t.respond}
          href="/pro/avis"
        />
      )}
      {missingPhoto && (
        <FoldRow
          icon={Camera}
          title={fr.pro.dashboard.photo.title}
          detail={fr.pro.dashboard.photo.text}
          href={settingsHref("profil")}
        />
      )}
      {grade && (
        <FoldRow
          icon={Award}
          title={t.levelTitle}
          detail={t.points(
            grade.xp,
            grade.reward
              ? t.rewardAt(grade.xp + grade.reward.points)
              : grade.nextXp === null
                ? t.maxLevel
                : t.nextAt(grade.nextXp),
          )}
          trailing={
            grade.newBadge && (
              <span className="shrink-0 rounded-pill bg-ink px-2.5 py-0.5 text-xs font-semibold text-surface">
                {fr.pro.grade.newBadgeShort}
              </span>
            )
          }
          href="/pro/grade"
        />
      )}
    </FoldGroup>
  );
}
