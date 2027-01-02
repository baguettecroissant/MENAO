"use client";

import type { TeamNeed } from "@menao/core";
import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { describeActivity } from "@/components/admin/overview";
import { Due, Face, RowObject } from "@/components/admin/face";
import { usePageLive } from "@/components/admin/live-refresh";
import { TASKS_HREF, adminPlace } from "@/components/admin/sections";
import { TeamLink, useTeamAccess } from "@/components/admin/team-access";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ARTISANS_GOAL, type Coverage, type HomeCap } from "@/lib/admin/home";
import type { ActivityItem } from "@/lib/admin/overview";
import {
  FAMILY_OBJECT,
  isLate,
  taskAction,
  taskHref,
  taskKey,
  taskText,
  type TeamTask,
} from "@/lib/admin/task-text";
import {
  formatDayMonth,
  formatEuros,
  formatMonthName,
  formatTimeAgo,
  formatToday,
} from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

const h = fr.admin.home;
const t = fr.admin.tasks;
const count = (n: number) => n.toLocaleString("fr-FR");

/**
 * Accueil de l'administration (F-479, ADR 0640) : ce qui presse, ce qui vient de se passer et, pour
 * la direction, le cap, la carte des demandes qui manquent et qui fait quoi.
 */
export function AdminHomeScreen() {
  const { data, dataUpdatedAt } = useAdminView("accueil");
  const { access, firstName } = useTeamAccess();
  const live = usePageLive();
  if (data === undefined) return <PageLoading inMain />;
  const now = new Date(dataUpdatedAt);
  const { tasks, activity, direction } = data;
  const late = tasks?.filter((task) => isLate(task, now)).length ?? 0;
  const calls = access.role === "admin" ? [] : (tasks ?? []).filter((x) => x.family === "appels");
  const feed = <LiveFeed items={activity} now={now} live={live} />;

  return (
    <>
      <div className="ad-head">
        <div>
          <h1 className="ad-title">{h.hello(firstName)}</h1>
          <p className="mt-1 text-muted-foreground">
            {[`${formatToday(now)}.`, tasks && (late ? h.late(late) : h.onTime)]
              .filter(Boolean)
              .join(" ")}
          </p>
        </div>
        <form action="/admin/recherche" role="search">
          <label className="ad-search">
            <Search aria-hidden="true" className="size-5 shrink-0" />
            <input
              type="search"
              name="q"
              maxLength={100}
              placeholder={h.search}
              aria-label={h.search}
            />
          </label>
        </form>
      </div>
      {direction ? (
        <>
          {direction.cap && <Cap cap={direction.cap} />}
          <div className="ad-home">
            <div className="ad-home-main">
              <Queue tasks={tasks} now={now} max={5} />
              {direction.coverage && <CoverageCard coverage={direction.coverage} />}
            </div>
            <div className="ad-pile">
              {feed}
              <Workload tasks={tasks ?? []} members={direction.members} />
            </div>
          </div>
        </>
      ) : (
        <div className="ad-two">
          <Queue tasks={tasks} now={now} max={8} />
          <div className="ad-pile">
            {calls.length > 0 && (
              <section className="ad-card">
                <div className="ad-card-head">
                  <h2>{h.callBack}</h2>
                </div>
                {calls.slice(0, 4).map((task) => (
                  <Link key={task.id} href={taskHref(task) as AnyRoute} className="ad-row">
                    <RowObject name="combine" />
                    <span className="ad-text">
                      <b>{task.who ?? t.titles.rappel}</b>
                      <small>{taskText(task).title}</small>
                    </span>
                    <Due dueAt={task.dueAt} now={now} />
                  </Link>
                ))}
              </section>
            )}
            {feed}
          </div>
        </div>
      )}
    </>
  );
}

/** Rien à faire : le café de la pause. */
export function TasksDone() {
  return (
    <div className="ad-empty">
      <RowObject name="cafe" />
      <h2>{t.doneTitle}</h2>
      <p className="text-muted-foreground">{t.doneText}</p>
    </div>
  );
}

/** La première chose à faire en grand, puis les suivantes. */
function Queue({ tasks, now, max }: { tasks: TeamTask[] | null; now: Date; max: number }) {
  const [first, ...rest] = tasks ?? [];
  const text = first && taskText(first);
  return (
    <section className="ad-card overflow-hidden">
      <div className="ad-card-head">
        <h2>{fr.admin.sections.tasks}</h2>
        {first && (
          <Link href={TASKS_HREF as AnyRoute} className="ad-link">
            {h.seeAll}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {tasks === null ? (
        <div className="px-6 pb-6">
          <Alert tone="error">{t.unavailable}</Alert>
        </div>
      ) : first && text ? (
        <>
          <div className="ad-first">
            <RowObject name={FAMILY_OBJECT[first.family]} />
            <div className="ad-text">
              <Due dueAt={first.dueAt} now={now} />
              <b>{text.title}</b>
              <span className="text-muted-foreground">{text.detail}</span>
            </div>
            <Link href={taskHref(first) as AnyRoute} data-main="" className="ad-btn">
              {taskAction(first)}
            </Link>
          </div>
          {rest.slice(0, max - 1).map((task) => (
            <TaskRow key={taskKey(task)} task={task} href={taskHref(task)} now={now} />
          ))}
        </>
      ) : (
        <TasksDone />
      )}
    </section>
  );
}

export function TaskRow({
  task,
  href,
  now,
  current,
}: {
  task: TeamTask;
  href: string;
  now: Date;
  current?: boolean;
}) {
  const { title, detail } = taskText(task);
  return (
    <Link
      href={href as AnyRoute}
      scroll={false}
      aria-current={current ? "true" : undefined}
      className="ad-row"
    >
      <RowObject name={FAMILY_OBJECT[task.family]} />
      <span className="ad-text">
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      <Due dueAt={task.dueAt} now={now} />
      <Face name={task.owner} />
    </Link>
  );
}

/** Le cap de la direction : quatre chiffres, chacun mène à sa rubrique. */
function Cap({ cap }: { cap: HomeCap }) {
  const { artisans, requests, quotes, paying } = cap;
  const missing = Math.max(0, requests.due - requests.received);
  const lastDay = new Date(`${requests.month.slice(0, 7)}-01T12:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const cells = [
    {
      href: "/admin/artisans",
      label: h.artisans,
      value: count(artisans.online),
      goal: h.artisansGoal(count(ARTISANS_GOAL)),
      share: artisans.online / ARTISANS_GOAL,
      hint: h.artisansHint(artisans.added),
    },
    {
      href: "/admin/tour-de-controle",
      label: h.requests(ofMonth(formatMonthName(requests.month.slice(0, 7)))),
      value: count(requests.received),
      goal: requests.due ? h.requestsGoal(count(requests.due)) : null,
      share: requests.due ? requests.received / requests.due : null,
      hint: requests.due
        ? h.requestsHint(missing, formatDayMonth(lastDay.toISOString()))
        : h.requestsNone,
    },
    {
      href: "/admin/chantiers",
      label: h.quotes,
      value: count(quotes.signed),
      goal: null,
      share: null,
      hint: h.quotesHint(formatEuros(quotes.cents)),
    },
    {
      href: "/admin/abonnements",
      label: h.paying,
      value: count(paying.count),
      goal: null,
      share: null,
      hint: h.payingHint(formatEuros(paying.monthlyCents)),
    },
  ];
  return (
    <section aria-label={h.cap} className="ad-card ad-cap">
      {cells.map((cell) => (
        <Link key={cell.label} href={cell.href as AnyRoute}>
          <span>{cell.label}</span>
          <span className="ad-number">
            {cell.value} {cell.goal && <small>{cell.goal}</small>}
          </span>
          {cell.share !== null && (
            <span aria-hidden="true" className="ad-gauge">
              <i style={{ width: `${Math.min(100, cell.share * 100)}%` }} />
            </span>
          )}
          <span className="text-[0.85rem] text-muted-foreground">{cell.hint}</span>
        </Link>
      ))}
    </section>
  );
}

/** « de décembre », « d'avril ». */
const ofMonth = (month: string) => (/^[aeiouyéèh]/i.test(month) ? `d'${month}` : `de ${month}`);

const level = (onTime: number, total: number) =>
  total === 0 ? "none" : onTime / total >= 0.95 ? "all" : onTime / total >= 0.5 ? "half" : "few";

/** Où il manque des demandes : chaque case mène à son métier et à son secteur dans Croissance. */
function CoverageCard({ coverage }: { coverage: Coverage }) {
  const names = fr.admin.sectorsShort;
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>{h.coverage}</h2>
        <Link href={"/admin/tour-de-controle" as AnyRoute} className="ad-link">
          {h.coverageLink}
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="ad-cover" style={{ "--cols": coverage.sectors.length } as CSSProperties}>
        <span />
        {coverage.sectors.map((sector) => (
          <span key={sector}>{names[sector] ?? sector}</span>
        ))}
        {coverage.rows.map((row) => (
          <CoverageRow key={row.trade} row={row} sectors={coverage.sectors} />
        ))}
      </div>
      <p className="ad-legend">
        <span>{h.coverageLegend}</span>
        {(
          [
            ["all", h.coverageAll],
            ["half", h.coverageHalf],
            ["few", h.coverageFew],
            ["none", h.coverageNone],
          ] as const
        ).map(([key, label]) => (
          <span key={key}>
            <i aria-hidden="true" data-level={key} />
            {label}
          </span>
        ))}
      </p>
    </section>
  );
}

function CoverageRow({ row, sectors }: { row: Coverage["rows"][number]; sectors: number[] }) {
  return (
    <>
      <b>{row.label}</b>
      {row.cells.map((cell, i) => (
        <Link
          key={cell.key}
          href={`/admin/tour-de-controle?case=${encodeURIComponent(cell.key)}` as AnyRoute}
          data-level={level(cell.onTime, cell.total)}
          aria-label={h.coverageCell(
            row.label,
            fr.admin.sectorsShort[sectors[i] ?? 0] ?? "",
            cell.onTime,
            cell.total,
          )}
          className="ad-cell"
        >
          {cell.total ? `${cell.onTime}/${cell.total}` : "0"}
        </Link>
      ))}
    </>
  );
}

/** Droit qui ouvre une adresse : les messages sont rangés avec « À traiter », ouverte à tous. */
const needOf = (href: string): TeamNeed =>
  href.startsWith("/admin/tickets")
    ? ["clients"]
    : (adminPlace(href.split("?")[0] ?? "")?.section.need ?? "direction");

/** Ce qui vient de se passer sur MENAO, sans identité des particuliers. */
function LiveFeed({ items, now, live }: { items: ActivityItem[]; now: Date; live: boolean }) {
  const rows = items
    .flatMap((item) => {
      const described = describeActivity(item);
      return described ? [{ item, ...described }] : [];
    })
    .slice(0, 8);
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>{h.live}</h2>
        {live && (
          <span
            aria-hidden="true"
            className="size-2.5 animate-pulse rounded-full bg-success motion-reduce:animate-none"
          />
        )}
        <Link href={"/admin/activite" as AnyRoute} className="ad-link">
          {h.seeAll}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="px-6 pb-6 text-muted-foreground">{h.liveEmpty}</p>
      ) : (
        <ul className="ad-live">
          {rows.map(({ item, label, detail, href }, i) => (
            <li key={`${item.occurredAt}-${i}`}>
              <b>
                {href ? (
                  <TeamLink need={needOf(href)} href={href}>
                    {label}
                  </TeamLink>
                ) : (
                  label
                )}
              </b>
              <time dateTime={item.occurredAt}>{formatTimeAgo(item.occurredAt, now)}</time>
              {detail && <span>{detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Qui s'occupe de quoi : le nombre d'éléments de chacun, et ce que personne n'a pris. */
function Workload({ tasks, members }: { tasks: TeamTask[]; members: string[] }) {
  const owners = [...new Set([...members, ...tasks.flatMap((task) => task.owner ?? [])])];
  const of = (name: string | null) => tasks.filter((task) => task.owner === name).length;
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>{h.who}</h2>
      </div>
      {[...owners, null].map((name) => (
        <div key={name ?? ""} className="ad-person">
          <Face name={name} size="m" />
          <b className="flex-1 font-semibold">{name ?? h.whoNobody}</b>
          <span className="ad-number text-[1.375rem]!">{of(name)}</span>
        </div>
      ))}
    </section>
  );
}
