"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import { STAGE_COLORS } from "@menao/ui-tokens";
import type { MonitoredDocumentType, MonthAgainstPrevious, TodoItem } from "@menao/core";
import { ArrowRight, Camera, ChevronRight, Star } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { DayLeaf, RealObject } from "@/components/objects/objects";
import { TradeTools } from "@/components/objects/trade-tools";
import { BadgeIcon } from "@/components/pro/grade/badge-icon";
import { AllDone, TodoObject, todoLine } from "@/components/pro/todo-list";
import { fr } from "@/i18n/fr";
import type { DashboardDayItem, DashboardHero } from "@/lib/artisan/dashboard-data";
import { formatDay, formatDayLong, formatTime } from "@/lib/format";
import { RevenueBars, ResponseRing, StageTag } from "./live-kit";

/**
 * Blocs de l'accueil « ma journée » de l'espace pro sur le site (lot 102, F-246, ADR 0444) : carte
 * du chantier du jour, journée heure par heure, « À faire maintenant » en cartes, « Ce mois-ci »
 * et « À surveiller ». Aucune règle ici : tout vient de dashboardModel (@menao/core).
 */

const t = fr.proLive.home;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const card = "rounded-card border border-border bg-surface shadow-card";
const focusRing = "focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
const pillWhite = `inline-flex h-9 items-center gap-1.5 rounded-pill bg-surface px-3.5 text-sm font-semibold text-foreground ${focusRing}`;

/** Titre de section avec nombre en pastille et lien à droite. */
export function HomeSectionTitle({
  id,
  title,
  count,
  action,
}: {
  id: string;
  title: string;
  count?: number;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <h2 id={id} className="text-xl">
          {title}
        </h2>
        {count !== undefined && count > 0 && (
          <span
            aria-hidden="true"
            className="rounded-pill bg-foreground px-2.5 py-0.5 text-[0.8125rem] font-bold text-surface tabular-nums"
          >
            {count}
          </span>
        )}
      </div>
      {action}
    </div>
  );
}

/** Carte du haut : le chantier du jour en photo, sinon le prochain rendez-vous, sinon une demande. */
export function HeroCard({
  hero,
  base,
  now,
}: {
  hero: DashboardHero | null;
  base: string;
  now: Date;
}) {
  if (!hero) {
    return (
      <div
        className={`flex min-h-[19.5rem] flex-col items-center justify-center gap-3 p-6 text-center ${card}`}
      >
        <RealObject name="planchette" className="size-24" />
        <p className="max-w-xs text-sm text-muted-foreground">{t.emptyDay}</p>
      </div>
    );
  }
  if (hero.kind === "demande") {
    return (
      <Link
        href={`${base}/demandes/${hero.requestId}` as Route}
        className={`group flex min-w-0 flex-col overflow-hidden transition-shadow hover:shadow-raised sm:min-h-[19.5rem] 3xl:flex-row-reverse ${card} ${focusRing}`}
      >
        <TradeTools
          trade={hero.tradeCode}
          seed={hero.requestId}
          show="row"
          className="h-32 w-full sm:h-36 3xl:h-auto 3xl:w-1/2"
        />
        <span className="flex flex-1 items-end justify-between gap-4 p-5 sm:px-6">
          <span className="flex min-w-0 flex-col gap-1.5">
            <span className="text-sm font-semibold text-muted-foreground">{t.heroRequest}</span>
            <span className="font-display text-[1.75rem] leading-[1.08] font-bold tracking-[-0.02em]">
              {hero.title}
            </span>
            {hero.place && <span className="text-[0.9375rem] text-label">{hero.place}</span>}
            <span className="mt-1.5 inline-flex items-center gap-1.5 self-start rounded-pill bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground group-hover:bg-primary-hover">
              {t.seeRequest}
              <ArrowRight aria-hidden="true" className="size-4" />
            </span>
          </span>
          <ResponseRing createdAt={hero.createdAt} expiresAt={hero.expiresAt} now={now} size={64} />
        </span>
      </Link>
    );
  }
  const href = `${base}/chantiers/${hero.chantierId}`;
  const subtitle = [hero.place, hero.client].filter(Boolean).join(" · ");
  const label =
    hero.kind === "chantier"
      ? t.heroChantier
      : `${t.heroAppointment} · ${t.kinds[hero.appointment]} ${formatDayLong(hero.startsAt)}, ${formatTime(hero.startsAt)}`;
  const stageColor = hero.stage ? STAGE_COLORS[hero.stage].fg : null;
  const workDay = hero.kind === "chantier" ? hero.workDay : null;
  return (
    <div className="relative isolate flex min-h-[19.5rem] min-w-0 overflow-hidden rounded-[1.625rem] bg-foreground shadow-raised">
      {hero.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire (règle 8), sans optimisation payante (règle 13)
        <img src={hero.photoUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      ) : (
        <span className="absolute inset-0 -z-10">
          <TradeTools
            trade={hero.tradeCode}
            seed={hero.chantierId}
            show="two"
            className="size-full"
          />
        </span>
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-[rgba(10,14,26,0.05)] from-25% to-[rgba(10,14,26,0.85)]"
      />
      <div className="absolute top-4 left-4 flex flex-wrap gap-2">
        {hero.stage && <StageTag stage={hero.stage} onImage />}
        {workDay && (
          <span className="rounded-chip bg-surface/95 px-2.5 py-1 text-xs font-bold text-foreground">
            {t.workDay(workDay.index, workDay.count)}
          </span>
        )}
      </div>
      <div className="mt-auto flex w-full flex-col gap-2 p-5 text-white sm:p-6">
        <span className="text-[0.84rem] font-semibold opacity-85">{label}</span>
        <Link
          href={href as Route}
          className={`font-display text-[1.625rem] leading-[1.05] font-bold tracking-[-0.02em] after:absolute after:inset-0 sm:text-[1.875rem] ${focusRing} rounded-md`}
        >
          {hero.title}
        </Link>
        <span className="flex flex-wrap items-center justify-between gap-3 text-[0.9rem] font-medium">
          <span>{subtitle}</span>
          {hero.kind === "chantier" && (
            <Link href={`${href}#journal` as Route} className={`relative z-10 ${pillWhite}`}>
              <Camera aria-hidden="true" className="size-4" />
              {t.addPhoto}
            </Link>
          )}
        </span>
        {workDay && (
          <span aria-hidden="true" className="flex gap-1">
            <span className="h-1.5 rounded-pill bg-white" style={{ flex: workDay.index }} />
            <span
              className="h-1.5 rounded-pill bg-white/35"
              style={{ flex: Math.max(0, workDay.count - workDay.index) }}
            />
          </span>
        )}
        {!workDay && stageColor && (
          <span
            aria-hidden="true"
            className="h-1.5 rounded-pill"
            style={{ background: stageColor }}
          />
        )}
      </div>
    </div>
  );
}

/** Journée heure par heure, avec la ligne rouge « maintenant » et la pastille de l'élément en cours. */
export function DayCard({
  items,
  currentId,
  now,
  base,
  agendaHref,
}: {
  items: DashboardDayItem[];
  currentId: string | null;
  now: Date;
  base: string;
  agendaHref: string | null;
}) {
  const nowIndex = items.findIndex((i) => Date.parse(i.start) > now.getTime());
  const nowLine = (
    <li aria-hidden="true" className="flex items-center gap-3">
      <span className="w-12 text-[0.78rem] font-bold text-danger tabular-nums">
        {formatTime(now.toISOString())}
      </span>
      <span className="relative h-0.5 flex-1 bg-danger">
        <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
      </span>
    </li>
  );
  return (
    <section
      aria-labelledby="journee"
      className={`flex flex-col gap-4 px-5 py-4.5 sm:min-h-[19.5rem] ${card}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="journee" className="text-[1.1875rem]">
          {t.dayTitle}
        </h2>
        {agendaHref && (
          <Link
            href={agendaHref as Route}
            className={`rounded-md text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
          >
            {t.agenda}
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <div className="my-auto flex flex-col items-center gap-3 pb-3">
          <DayLeaf iso={now.toISOString()} className="w-20" />
          <p className="text-center text-sm text-muted-foreground">{t.emptyDay}</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-3.5">
          {items.map((item, index) => {
            const done = Date.parse(item.start) + item.durationMinutes * 60_000 <= now.getTime();
            const color = item.stage
              ? STAGE_COLORS[item.stage].fg
              : item.kind === "creneau"
                ? "var(--color-muted-foreground)"
                : "var(--color-primary)";
            const href = item.chantierId
              ? `${base}/chantiers/${item.chantierId}`
              : item.requestId
                ? `${base}/demandes/${item.requestId}`
                : null;
            const body = (
              <>
                <span className="w-12 pt-px text-sm font-bold text-label tabular-nums">
                  {formatTime(item.start)}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-1 size-3 shrink-0 rounded-full"
                  style={{
                    background: color,
                    boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 14%, transparent)`,
                  }}
                />
                {/* Carte étroite (iPad, téléphone) : « Maintenant » passe sous le titre au lieu de le couper. */}
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="flex min-w-[min(10rem,100%)] flex-1 flex-col gap-px">
                    <span className="line-clamp-2 text-[0.9375rem] leading-snug font-semibold text-pretty">
                      {item.title ?? t.kinds[item.kind]}
                    </span>
                    <span className="truncate text-[0.84rem] text-muted-foreground">
                      {[t.kinds[item.kind], item.place].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {item.id === currentId && Date.parse(item.start) <= now.getTime() && (
                    <span
                      className="shrink-0 rounded-chip px-2.5 py-1 text-xs font-bold"
                      style={{
                        color: STAGE_COLORS.travaux.fg,
                        background: STAGE_COLORS.travaux.bg,
                      }}
                    >
                      {t.now}
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <FragmentWithNow key={item.id} showNow={index === nowIndex} nowLine={nowLine}>
                <li className={done && item.id !== currentId ? "opacity-50" : ""}>
                  {href ? (
                    <Link
                      href={href as Route}
                      className={`-mx-2 flex items-start gap-3 rounded-input px-2 py-1 hover:bg-background ${focusRing}`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 py-1">{body}</div>
                  )}
                </li>
              </FragmentWithNow>
            );
          })}
          {nowIndex === -1 && nowLine}
        </ol>
      )}
    </section>
  );
}

function FragmentWithNow({
  showNow,
  nowLine,
  children,
}: {
  showNow: boolean;
  nowLine: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      {showNow && nowLine}
      {children}
    </>
  );
}

/**
 * « À faire maintenant » en cartes (une action par carte) : quatre d'abord, « Tout voir » déplie
 * le reste. Demande : anneau du temps qui reste.
 */
export function TodoCards({
  items,
  base,
  windows,
  now,
}: {
  items: TodoItem[];
  base: string;
  /** Dates de la demande (création, expiration) pour l'anneau, par identifiant. */
  windows: Record<string, { createdAt: string; expiresAt: string }>;
  now: Date;
}) {
  const [all, setAll] = useState(false);
  if (items.length === 0) {
    return <AllDone />;
  }
  const shown = all ? items : items.slice(0, 4);
  return (
    <section aria-labelledby="todo-title" className="flex flex-col gap-3">
      <HomeSectionTitle
        id="todo-title"
        title={t.todoTitle}
        count={items.length}
        action={
          items.length > 4 && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll((v) => !v)}
              className={`rounded-md text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
            >
              {all ? t.seeLess : t.seeAll}
            </button>
          )
        }
      />
      <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((item, index) => {
          const l = todoLine(item, base);
          const window = item.kind === "demande" ? windows[item.id] : undefined;
          const action =
            item.kind === "demande"
              ? t.seeRequest
              : item.kind === "rdv"
                ? t.openChantier
                : l.accessory;
          return (
            <li key={l.key}>
              <Link
                href={l.href as Route}
                aria-label={[l.title, l.detail, l.accessoryLabel ?? l.accessory]
                  .filter(Boolean)
                  .join(", ")}
                // Au téléphone : l'objet à gauche, le délai à droite, le texte et le bouton entre les deux.
                className={`group grid h-full grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-x-3.5 gap-y-1 p-4 transition-shadow hover:shadow-raised sm:flex sm:min-h-[11.875rem] sm:flex-col sm:gap-2.5 ${card} ${focusRing}`}
              >
                <span className="contents sm:flex sm:items-start sm:justify-between sm:gap-3">
                  <TodoObject line={l} className="size-14 max-sm:row-span-3" />
                  {window && (
                    <span className="max-sm:col-start-3 max-sm:row-span-2 max-sm:row-start-1">
                      <ResponseRing
                        createdAt={window.createdAt}
                        expiresAt={window.expiresAt}
                        now={now}
                        size={46}
                      />
                    </span>
                  )}
                </span>
                <span className="text-[0.97rem] leading-tight font-semibold max-sm:col-start-2 max-sm:row-start-1">
                  {l.title}
                </span>
                {l.detail && (
                  <span className="line-clamp-2 text-[0.84rem] leading-snug text-muted-foreground max-sm:col-start-2 max-sm:row-start-2">
                    {l.detail}
                  </span>
                )}
                <span
                  className={`mt-auto inline-flex h-9 items-center self-start rounded-pill px-4 text-sm font-semibold max-sm:col-start-2 max-sm:row-start-3 max-sm:mt-2 max-sm:justify-self-start ${
                    index === 0
                      ? "bg-primary text-primary-foreground group-hover:bg-primary-hover"
                      : "border border-border-strong bg-surface text-foreground"
                  }`}
                >
                  {action}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** « Ce mois-ci » : encaissé du mois face au mois précédent entier, barres, à venir et soldes. */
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
    previousCents: number;
    against: MonthAgainstPrevious;
    bars: { month: string; cents: number; current: boolean }[];
    since: { month: string; cents: number } | null;
  };
  upcomingCents: number;
  toCollectCents: number;
  /** Lien vers Argent ; aucun dans les exemples. */
  moneyHref: string | null;
}) {
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
    new Date(`${month.month}-15T12:00:00Z`),
  );
  const sinceName = month.since
    ? new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
        new Date(`${month.since.month}-15T12:00:00Z`),
      )
    : null;
  const share = month.against ? Math.min(100, month.against.percent) : 0;
  return (
    // Colonnes et taille du montant suivent la largeur de la carte, pas celle de l'écran : sur iPad
    // couché, le menu prend sa part et le montant doit rester entier.
    <div className={`@container ${card}`}>
      <div className="grid grid-cols-1 gap-6 px-5 py-5 @xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @xl:items-end @xl:px-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="flex flex-col gap-2.5">
          <span className="text-[0.9375rem] font-semibold">{t.collectedIn(monthName)}</span>
          <span className="font-display text-[2.5rem] leading-none font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums @xl:text-[2.125rem] @[40rem]:text-[2.5rem] @3xl:text-[2.875rem]">
            {euros.format(month.cents / 100)}
          </span>
          {month.against && (
            <span
              role="meter"
              aria-label={
                month.against.kind === "depasse"
                  ? t.against.depasse(month.previousMonth)
                  : t.against.en_cours(month.against.percent, month.previousMonth)
              }
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={share}
              className="h-2 overflow-hidden rounded-pill bg-background"
            >
              <span
                className={`block h-full rounded-pill ${month.against.kind === "depasse" ? "bg-gradient-to-r from-primary to-success" : "bg-primary"}`}
                style={{ width: `${share}%` }}
              />
            </span>
          )}
          {month.against && (
            <span className="text-[0.84rem] leading-snug font-semibold">
              <span className={month.against.kind === "depasse" ? "text-success" : "text-label"}>
                {month.against.kind === "depasse"
                  ? t.against.depasse(month.previousMonth)
                  : t.against.en_cours(month.against.percent, month.previousMonth)}
              </span>
              <br />
              <span className="font-medium text-muted-foreground">
                {t.previousMonth(month.previousMonth, euros.format(month.previousCents / 100))}
              </span>
            </span>
          )}
          <dl className="mt-1 grid grid-cols-2 gap-2.5 border-t border-border pt-3">
            <div>
              <dt className="text-[0.8125rem] text-muted-foreground">{t.upcoming}</dt>
              <dd className="font-display text-[1.375rem] font-bold tabular-nums">
                {roundEuros.format(Math.round(upcomingCents / 100))}
              </dd>
            </div>
            <div>
              <dt className="text-[0.8125rem] text-muted-foreground">{t.toCollect}</dt>
              <dd className="font-display text-[1.375rem] font-bold tabular-nums">
                {roundEuros.format(Math.round(toCollectCents / 100))}
              </dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col gap-2">
          <span className="flex items-center justify-between gap-3 text-[0.8125rem] text-muted-foreground">
            <span>
              {month.since && sinceName
                ? t.since(sinceName, roundEuros.format(Math.round(month.since.cents / 100)))
                : null}
            </span>
            {moneyHref && (
              <Link
                href={moneyHref as Route}
                className={`inline-flex items-center gap-1 rounded-md font-semibold text-primary-strong hover:underline ${focusRing}`}
              >
                {t.money}
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            )}
          </span>
          <RevenueBars bars={month.bars} height={150} />
        </div>
      </div>
    </div>
  );
}

/** « À surveiller » : documents qui expirent, niveau, dernier avis sans réponse, photo de profil. */
export function WatchColumn({
  renewals,
  grade,
  review,
  missingPhoto,
  extra,
}: {
  renewals: { type: MonitoredDocumentType; dateFin: string; daysLeft: number }[];
  grade: {
    level: number;
    xp: number;
    nextXp: number | null;
    progress: number;
    badge: string | null;
    newBadge: boolean;
    reward: { label: string; points: number } | null;
  } | null;
  review: { id: string; authorName: string; score: number; comment: string } | null;
  missingPhoto: boolean;
  /** Autres cartes (rendez-vous des jours suivants). */
  extra?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-1">
      {renewals.map((r) => {
        const name = t.documentNames[r.type as keyof typeof t.documentNames] ?? r.type;
        return (
          <div
            key={r.type}
            role="alert"
            className="flex items-start gap-3.5 rounded-card border border-warning/30 bg-warning-soft p-4"
          >
            <RealObject name="chemise" className="size-14" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-[0.9375rem] leading-snug font-semibold">
                {t.documentAlert(name, r.daysLeft)}
              </span>
              <span className="text-[0.84rem] text-label">
                {t.documentAlertText(formatDay(r.dateFin), r.daysLeft < 0)}
              </span>
              <Link
                href={settingsHref("documents")}
                className={`inline-flex h-9 items-center self-start rounded-pill bg-foreground px-4 text-sm font-semibold text-surface hover:opacity-90 ${focusRing}`}
              >
                {t.documentAction}
              </Link>
            </span>
          </div>
        );
      })}
      {grade && (
        <Link
          href="/pro/grade"
          className={`flex items-center gap-3 px-4 py-3.5 transition-shadow hover:shadow-raised ${card} ${focusRing}`}
        >
          <BadgeIcon
            code={grade.badge ?? "main_d_argent"}
            unlocked={Boolean(grade.badge)}
            className="size-11"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-center justify-between gap-2">
              <span className="text-[0.9rem] font-semibold">{t.level(grade.level, grade.xp)}</span>
              <span className="flex items-center gap-1.5">
                {grade.newBadge && (
                  <span className="rounded-pill bg-primary px-2 py-0.5 text-[0.6875rem] font-semibold whitespace-nowrap text-primary-foreground">
                    {fr.pro.grade.newBadgeShort}
                  </span>
                )}
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-pill bg-warning-soft">
              <span
                className="block h-full rounded-pill bg-warning"
                style={{ width: `${Math.round(grade.progress * 100)}%` }}
              />
            </span>
            <span className="text-[0.78rem] text-muted-foreground">
              {grade.reward
                ? t.toNext(grade.reward.points, grade.reward.label)
                : grade.nextXp === null
                  ? t.maxLevel
                  : t.toNext(Math.max(0, grade.nextXp - grade.xp), null)}
            </span>
          </span>
        </Link>
      )}
      {review && (
        <Link
          href="/pro/avis"
          className={`flex items-start gap-3 px-4 py-3.5 transition-shadow hover:shadow-raised ${card} ${focusRing}`}
        >
          <span
            aria-label={t.reviewScore(review.score)}
            role="img"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success-soft font-bold text-success tabular-nums"
          >
            {review.score}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[0.9rem] font-semibold">{t.review(review.authorName)}</span>
            {review.comment && (
              <span className="line-clamp-2 text-[0.84rem] text-label">« {review.comment} »</span>
            )}
            <span className="inline-flex items-center gap-1 text-[0.84rem] font-semibold text-primary-strong">
              <Star aria-hidden="true" className="size-3.5" />
              {t.respond}
            </span>
          </span>
        </Link>
      )}
      {missingPhoto && (
        <Link
          href={settingsHref("profil")}
          className={`flex items-center gap-3 px-4 py-3.5 transition-shadow hover:shadow-raised ${card} ${focusRing}`}
        >
          <RealObject name="appareil" className="size-12" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[0.9rem] font-semibold">{fr.pro.dashboard.photo.title}</span>
            <span className="text-[0.84rem] text-muted-foreground">
              {fr.pro.dashboard.photo.text}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}
      {extra && <div className="md:col-span-2 xl:col-span-1">{extra}</div>}
    </div>
  );
}
