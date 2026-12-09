"use client";

import {
  TOWER,
  isPassingThrough,
  type LeadStatus,
  type Tower,
  type TowerArtisan,
  type TowerCampaign,
  type TowerCell,
  type TowerCellStatus,
} from "@menao/core";
import {
  Check,
  Copy,
  ExternalLink,
  Megaphone,
  Pencil,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { ButtonLink, StatusBadge, Tag, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import { sectorName, tradeLabel } from "@/lib/admin/control-tower-text";
import { SpendForm } from "./forms";

const t = fr.admin.tower;
const channels = fr.admin.launch.channels as Record<string, string>;

export type TowerLinks = {
  /** Adresse de la tour avec ces paramètres (les autres sont gardés). */
  href: (next: Record<string, string | null>) => string;
  /** Paramètres d'adresse du retour d'un formulaire. */
  back: string;
  /** Fiche d'un artisan ; null quand elle n'existe pas (données de démonstration). */
  artisanHref: (id: string) => string | null;
  siteUrl: string;
};

const CELL_TONE: Record<TowerCellStatus, string> = {
  critique: "bg-danger-soft text-danger",
  en_retard: "bg-warning-soft text-warning",
  a_l_heure: "bg-primary-soft text-primary-strong",
  atteint: "bg-success-soft text-success",
  vide: "bg-background text-subtle-foreground",
};
const BADGE_TONE: Record<
  TowerCellStatus,
  "danger" | "warning" | "primary" | "success" | "neutral"
> = {
  critique: "danger",
  en_retard: "warning",
  a_l_heure: "primary",
  atteint: "success",
  vide: "neutral",
};
const CAMPAIGN_TONE = {
  brouillon: "neutral",
  active: "success",
  en_pause: "warning",
  terminee: "neutral",
} as const;
const FILL: Record<LeadStatus, string> = {
  atteint: "bg-success",
  dans_les_temps: "bg-primary",
  en_retard: "bg-warning",
  manque: "bg-danger",
  hors_suivi: "bg-border-strong",
};

const pct = (value: number, scale: number) =>
  `${Math.max(0, Math.min(100, (100 * value) / Math.max(scale, 0.0001)))}%`;

// ---------------------------------------------------------------------------
// Grille des cases
// ---------------------------------------------------------------------------

/**
 * Grille métiers × secteurs : chaque case montre les demandes reçues sur les demandes attendues à
 * ce jour, ses artisans suivis et sa publicité. La couleur dit le retard ; le texte aussi.
 */
export function TowerGrid({
  tower,
  selected,
  links,
}: {
  tower: Tower;
  selected: string | null;
  links: TowerLinks;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <table className="w-full min-w-[38rem] table-fixed border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 w-28 bg-surface px-1 pb-1 text-left align-bottom text-xs font-semibold text-muted-foreground"
              >
                {t.grid.tradeHeader}
              </th>
              {tower.sectors.map((sector) => (
                <th
                  key={sector.number}
                  scope="col"
                  className="px-1 pb-1 text-left align-bottom text-xs leading-tight font-semibold text-muted-foreground"
                >
                  {sectorName(sector.number)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tower.trades.map((trade) => (
              <tr key={trade.code}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface px-1 text-left text-[0.8125rem] font-semibold"
                >
                  {trade.label}
                </th>
                {tower.sectors.map((sector) => {
                  const cell = tower.cells.find(
                    (c) => c.trade === trade.code && c.sector === sector.number,
                  );
                  return (
                    <td key={sector.number} className="p-0">
                      {cell && (
                        <GridCell
                          cell={cell}
                          trade={trade.label}
                          selected={cell.key === selected}
                          href={links.href({ case: cell.key, vue: null, campagne: null })}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label={t.grid.legend} className="flex flex-wrap gap-x-4 gap-y-1.5">
        {(["critique", "en_retard", "a_l_heure", "atteint", "vide"] as const).map((status) => (
          <li key={status} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span aria-hidden="true" className={`size-3 rounded-[4px] ${CELL_TONE[status]}`}>
              <span className="block size-full rounded-[4px] bg-current opacity-60" />
            </span>
            {t.statuses[status]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GridCell({
  cell,
  trade,
  selected,
  href,
}: {
  cell: TowerCell;
  trade: string;
  selected: boolean;
  href: string;
}) {
  const sector = sectorName(cell.sector);
  const empty = cell.artisans.length === 0 && cell.campaigns.length === 0 && cell.requests === 0;
  if (empty) {
    return (
      <span className="flex min-h-[4.25rem] items-center justify-center rounded-input bg-background/60 text-subtle-foreground">
        <span aria-hidden="true">·</span>
        <span className="sr-only">{t.grid.emptyLabel(trade, sector)}</span>
      </span>
    );
  }
  const active = cell.campaigns.filter((c) => c.status === "active").length;
  // Artisans suivis installés dans la case (ceux de passage comptent seulement dans les chiffres).
  const based = cell.artisans.filter((a) => a.tracked && !isPassingThrough(a, cell.sector)).length;
  return (
    <Link
      href={href as Route}
      scroll={false}
      prefetch={false}
      aria-current={selected ? "true" : undefined}
      aria-label={t.grid.cellLabel({
        trade,
        sector,
        status: t.statuses[cell.status],
        received: t.count(cell.received),
        expected: t.count(cell.expected),
        artisans: based,
      })}
      className={`flex min-h-[4.25rem] flex-col justify-between gap-1 rounded-input px-2.5 py-2 transition-shadow ${CELL_TONE[cell.status]} ${focusRing} ${
        selected
          ? "shadow-[0_0_0_2px_var(--color-foreground)]"
          : "hover:shadow-[0_0_0_2px_var(--color-border-strong)]"
      }`}
    >
      <span className="flex items-baseline justify-between gap-1.5">
        {/* Même format dans toutes les cases (F-267) : reçues / attendues, « — » sans objectif. */}
        <span className="text-[0.9375rem] leading-none font-bold whitespace-nowrap tabular-nums">
          {t.grid.ratio(
            t.count(cell.received),
            cell.tracked > 0 ? t.count(cell.expected) : t.grid.noTarget,
          )}
        </span>
        <span className="flex items-center gap-0.5 text-[0.6875rem] leading-none font-semibold tabular-nums opacity-80">
          <Users aria-hidden="true" className="size-3" />
          {based}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface/70"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-current"
          style={{ width: pct(cell.received, Math.max(cell.due, cell.received)) }}
        />
      </span>
      <span className="flex min-h-3.5 items-center gap-1 text-[0.6875rem] leading-none font-semibold">
        {active > 0 ? (
          <>
            <Megaphone aria-hidden="true" className="size-3 shrink-0" />
            <span className="tabular-nums">{t.perDayShort(t.euros(cell.dailyBudget))}</span>
          </>
        ) : cell.late > 0 ? (
          <>
            <TriangleAlert aria-hidden="true" className="size-3 shrink-0" />
            {t.grid.noCampaign}
          </>
        ) : null}
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Fiche d'une case
// ---------------------------------------------------------------------------

/** Lien de l'annonce, à copier. */
function CampaignLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate rounded-chip bg-background px-2 py-1 font-mono text-xs">
        {url}
      </span>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          });
        }}
        className={`flex size-8 shrink-0 items-center justify-center rounded-chip text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`}
      >
        {copied ? (
          <Check aria-hidden="true" className="size-4 text-success" />
        ) : (
          <Copy aria-hidden="true" className="size-4" />
        )}
        <span className="sr-only" role="status">
          {copied ? t.campaigns.copied : t.campaigns.copy}
        </span>
      </button>
    </span>
  );
}

/** Une campagne : statut, canal, budget, dépense, demandes, coût, lien de l'annonce. */
export function CampaignCard({ campaign, links }: { campaign: TowerCampaign; links: TowerLinks }) {
  const c = t.campaigns;
  const tooExpensive =
    campaign.costPerRequest !== null && campaign.costPerRequest > TOWER.maxRequestCost;
  return (
    <li className="flex flex-col gap-2.5 rounded-input border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-semibold break-words">{campaign.name}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone={CAMPAIGN_TONE[campaign.status]}>
              {c.statuses[campaign.status]}
            </StatusBadge>
            <Tag tone="neutral">{channels[campaign.channel] ?? campaign.channel}</Tag>
            {campaign.externalId && <Tag>{campaign.auto ? c.auto : c.linked}</Tag>}
          </span>
        </div>
        <span className="flex shrink-0 items-center">
          {campaign.link && (
            <a
              href={campaign.link}
              target="_blank"
              rel="noreferrer"
              className={`flex size-8 items-center justify-center rounded-chip text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`}
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              <span className="sr-only">{c.platform}</span>
            </a>
          )}
          <Link
            href={links.href({ vue: "campagnes", campagne: campaign.id, nouvelle: null }) as Route}
            scroll={false}
            prefetch={false}
            className={`flex size-8 items-center justify-center rounded-chip text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <span className="sr-only">{c.editLabel(campaign.name)}</span>
          </Link>
        </span>
      </div>
      <dl className="grid grid-cols-4 gap-2 text-xs">
        {(
          [
            [c.short.budget, t.euros(campaign.dailyBudget)],
            [c.short.spend, t.euros(campaign.spend)],
            [c.short.requests, t.count(campaign.requests)],
            [
              c.short.cost,
              campaign.costPerRequest === null ? t.kpis.none : t.euros(campaign.costPerRequest),
            ],
          ] as const
        ).map(([label, value], i) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="leading-tight text-muted-foreground">{label}</dt>
            <dd
              className={`text-sm font-semibold tabular-nums ${i === 3 && tooExpensive ? "text-danger" : ""}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <CampaignLink url={`${links.siteUrl}/p/${campaign.code}`} />
      <p className="text-xs text-muted-foreground">{c.projects(campaign.projects)}</p>
    </li>
  );
}

/** Un artisan de la case : demandes reçues sur son objectif, repère du rythme attendu. */
function ArtisanRow({
  artisan,
  trade,
  href,
}: {
  artisan: TowerArtisan;
  trade: string;
  href: string | null;
}) {
  const c = t.cell;
  const { progress } = artisan;
  const target = progress.target ?? 0;
  const scale = Math.max(target, artisan.receivedTotal, 1);
  const elsewhere = artisan.receivedTotal - (artisan.received[trade] ?? 0);
  return (
    <li className="flex flex-col gap-1.5 py-2.5">
      <div className="flex items-start justify-between gap-2">
        {href ? (
          <Link
            href={href as Route}
            prefetch={false}
            className={`min-w-0 truncate text-sm font-semibold hover:underline ${focusRing} rounded-sm`}
          >
            {artisan.name}
          </Link>
        ) : (
          <span className="min-w-0 truncate text-sm font-semibold">{artisan.name}</span>
        )}
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {artisan.tracked ? c.progress(artisan.receivedTotal, target) : artisan.receivedTotal}
        </span>
      </div>
      {artisan.tracked && (
        <div
          aria-hidden="true"
          className="relative h-2 w-full overflow-hidden rounded-full bg-background"
        >
          <span
            className={`absolute inset-y-0 left-0 rounded-full ${FILL[progress.status]}`}
            style={{ width: pct(artisan.receivedTotal, scale) }}
          />
          {!progress.closed && artisan.expected > 0 && artisan.expected < target && (
            <span
              className="absolute inset-y-[-2px] w-0.5 bg-foreground/50"
              style={{ left: pct(artisan.expected, scale) }}
            />
          )}
        </div>
      )}
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {artisan.trial && (
          <span className="font-semibold text-primary-strong">
            {artisan.trialEnd ? c.trialEnd(formatDayMonth(artisan.trialEnd)) : c.trial}
          </span>
        )}
        {artisan.paused && <span className="font-semibold text-warning">{c.paused}</span>}
        {artisan.absent && <span className="font-semibold text-warning">{c.absent}</span>}
        {!artisan.visible && <span className="font-semibold text-warning">{c.hidden}</span>}
        {artisan.reachable && progress.target === null && <span>{c.untracked}</span>}
        {artisan.tracked && !progress.closed && progress.status !== "atteint" && (
          <span>{c.expected(artisan.expected)}</span>
        )}
        {elsewhere > 0 && <span>{c.otherTrade(elsewhere)}</span>}
        {artisan.sectors.length > 1 && (
          <span>
            {c.sectors(
              artisan.sectors.map((s) => `${sectorName(s.sector)} ${Math.round(s.share * 100)} %`),
            )}
          </span>
        )}
        {artisan.direct > 0 && <span>{c.direct(artisan.direct)}</span>}
        <span>{artisan.last ? c.last(formatDayMonth(artisan.last)) : c.never}</span>
      </p>
    </li>
  );
}

/**
 * Fiche d'une case : état, budget conseillé expliqué, campagnes avec saisie des dépenses, et ses
 * artisans, le moins servi en premier.
 */
export function CellPanel({
  tower,
  cell,
  links,
}: {
  tower: Tower;
  cell: TowerCell;
  links: TowerLinks;
}) {
  const c = t.cell;
  const today = tower.today;
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  // Les campagnes relevées chez Meta n'ont rien à saisir (ADR 0424).
  const spendable = cell.campaigns.filter(
    (campaign) =>
      !campaign.auto && (campaign.status === "active" || campaign.status === "en_pause"),
  );
  // Artisans installés dans la case, et artisans de passage (moins du quart de leur présence).
  const based = cell.artisans.filter((a) => !isPassingThrough(a, cell.sector));
  const passing = cell.artisans.filter((a) => isPassingThrough(a, cell.sector));
  const stats = [
    [c.stats.tracked, t.count(based.filter((a) => a.tracked).length)],
    [c.stats.received, t.grid.ratio(t.count(cell.received), t.count(cell.expected))],
    [c.stats.requests, t.count(cell.requests)],
    [c.stats.capacity, cell.capacity === null ? t.kpis.none : t.count(cell.capacity)],
  ] as const;
  const toBuy = cell.remaining / TOWER.artisansPerRequest;
  return (
    <section aria-label={c.label} className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <StatusBadgeRow status={cell.status} />
        <h2 className="text-xl leading-tight font-semibold">
          {tradeLabel(tower, cell.trade)}
          <span className="block text-base font-medium text-muted-foreground">
            {sectorName(cell.sector)}
          </span>
        </h2>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-input border border-border bg-border">
        {stats.map(([label, value], i) => (
          <div key={label} className="flex flex-col gap-0.5 bg-surface px-3 py-2.5">
            <dt
              className="text-xs text-muted-foreground"
              title={i === 3 ? c.capacityHint : undefined}
            >
              {label}
            </dt>
            <dd className="text-lg leading-none font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {cell.fleetTarget !== null && (
        <p className="text-sm">
          <span className="font-semibold">{c.fleet(t.count(cell.presence), cell.fleetTarget)}</span>{" "}
          <span className="text-muted-foreground">{c.fleetHint}</span>
        </p>
      )}
      {cell.unreachable > 0 && (
        <p className="text-xs text-muted-foreground">{c.unreachable(cell.unreachable)}</p>
      )}

      <div className="flex flex-col gap-2 rounded-input bg-foreground p-4 text-white">
        <h3 className="text-xs font-semibold tracking-wide text-white/70 uppercase">
          {c.budgetTitle}
        </h3>
        {tower.closed ? (
          <p className="text-sm text-white/80">{c.budgetClosed}</p>
        ) : cell.advisedDaily === 0 ? (
          <p className="text-sm text-white/80">
            {cell.tracked === 0
              ? c.budgetEmpty
              : cell.capped
                ? c.budgetCapped(t.euros(tower.spendCap))
                : c.budgetNone}
          </p>
        ) : (
          <>
            <p className="flex items-baseline gap-2">
              <span className="font-display text-[2rem] leading-none font-bold tabular-nums">
                {t.euros(cell.advisedDaily)}
              </span>
              <span className="text-sm text-white/70">{t.perDayUnit}</span>
            </p>
            <p className="text-sm text-white/80">
              {c.budgetText({
                remaining: t.count(cell.remaining),
                toBuy: t.count(Math.round(toBuy * 10) / 10),
                cost: t.euros(cell.cost),
                days: tower.daysLeft,
              })}
            </p>
            {cell.capped && (
              <p className="text-xs text-white/70">{c.capped(t.euros(tower.spendCap))}</p>
            )}
          </>
        )}
        {!tower.closed && (
          <p className="flex flex-wrap gap-x-3 gap-y-1 border-t border-white/15 pt-2 text-xs text-white/70">
            <span>{c.currentBudget(t.euros(cell.dailyBudget))}</span>
            <span>
              {cell.costObserved
                ? c.costObserved(t.euros(cell.cost))
                : c.costReference(t.euros(cell.cost))}
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{c.campaignsTitle}</h3>
          <ButtonLink
            href={
              links.href({
                vue: "campagnes",
                nouvelle: cell.sector > 0 ? cell.key : cell.trade,
                campagne: null,
              }) as Route
            }
            variant="outline"
            size="sm"
            scroll={false}
            prefetch={false}
            className="whitespace-nowrap"
          >
            <Plus aria-hidden="true" className="size-4" />
            {c.newCampaign}
          </ButtonLink>
        </div>
        {cell.campaigns.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.noCampaigns}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cell.campaigns.map((campaign) => (
              <CampaignCard key={campaign.id} campaign={campaign} links={links} />
            ))}
          </ul>
        )}
        {!tower.closed && spendable.length > 0 && (
          <details className="rounded-input border border-border p-3">
            <summary className={`cursor-pointer text-sm font-semibold ${focusRing} rounded-sm`}>
              {t.spend.title}
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">{t.spend.lead}</p>
              <SpendForm
                campaigns={spendable}
                defaultDay={yesterday >= tower.month ? yesterday : today}
                maxDay={today}
                back={links.back}
              />
            </div>
          </details>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{c.artisansTitle}</h3>
        {based.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.noArtisans}</p>
        ) : (
          <ul className="divide-y divide-border">
            {based.map((artisan) => (
              <ArtisanRow
                key={artisan.id}
                artisan={artisan}
                trade={cell.trade}
                href={links.artisanHref(artisan.id)}
              />
            ))}
          </ul>
        )}
        {passing.length > 0 && (
          <details className="border-t border-border pt-2">
            <summary className={`cursor-pointer text-sm text-muted-foreground ${focusRing}`}>
              {c.passing(passing.length)}
            </summary>
            <p className="pt-1 text-xs text-muted-foreground">{c.passingHint}</p>
            <ul className="divide-y divide-border">
              {passing.map((artisan) => (
                <ArtisanRow
                  key={artisan.id}
                  artisan={artisan}
                  trade={cell.trade}
                  href={links.artisanHref(artisan.id)}
                />
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

export function StatusBadgeRow({ status }: { status: TowerCellStatus }) {
  return (
    <span className="flex">
      <StatusBadge tone={BADGE_TONE[status]}>{t.statuses[status]}</StatusBadge>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Courbe du mois
// ---------------------------------------------------------------------------

/**
 * Courbe du mois : mises en relation reçues, cumulées (trait plein), face au rythme attendu
 * (pointillé), et la dépense publicitaire de chaque jour (barres). Les chiffres sont repris en
 * texte au-dessus : la courbe n'apporte que la forme.
 */
export function TowerCurve({ tower }: { tower: Tower }) {
  const c = t.curve;
  const days = tower.days;
  const last = days.at(-1);
  const monthStart = Date.parse(`${tower.month}T00:00:00Z`);
  const next = new Date(monthStart);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const total = Math.round((next.getTime() - monthStart) / 86_400_000);
  const W = 720;
  const H = 200;
  const PAD = { left: 8, right: 8, top: 12 };
  const LINE_H = 130;
  const BAR_TOP = 156;
  const BAR_H = 32;
  const top = Math.max(tower.totals.due, last?.received ?? 0, 1);
  const maxSpend = Math.max(...days.map((d) => d.spend), 1);
  const x = (i: number) => PAD.left + ((W - PAD.left - PAD.right) * (i + 0.5)) / Math.max(total, 1);
  const y = (value: number) => PAD.top + LINE_H - (LINE_H * value) / top;
  const path = (values: number[]) =>
    values
      .map((value, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(value).toFixed(1)}`)
      .join(" ");
  const received = days.map((d) => d.received);
  const expected = days.map((d) => d.expected);
  const barWidth = Math.max(4, (W - PAD.left - PAD.right) / Math.max(total, 1) - 6);
  const ticks = [1, 8, 15, 22, 29].filter((day) => day <= total);

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-primary" />
          <span className="text-muted-foreground">{c.received}</span>
        </li>
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-0 w-5 border-t-2 border-dashed border-muted-foreground"
          />
          <span className="text-muted-foreground">{c.expected}</span>
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-border-strong" />
          <span className="text-muted-foreground">{c.spend}</span>
        </li>
      </ul>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.aria} className="h-auto w-full">
        {[0, 0.5, 1].map((share) => (
          <line
            key={share}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(top * share)}
            y2={y(top * share)}
            className="stroke-border"
            strokeWidth={1}
          />
        ))}
        {days.length > 1 && (
          <>
            <path
              d={`${path(received)} L${x(days.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`}
              className="fill-primary/10"
            />
            <path
              d={path(expected)}
              fill="none"
              className="stroke-muted-foreground"
              strokeWidth={2}
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
            <path
              d={path(received)}
              fill="none"
              className="stroke-primary"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {last && (
          <circle
            cx={x(days.length - 1)}
            cy={y(last.received)}
            r={5}
            className="fill-primary stroke-surface"
            strokeWidth={2}
          />
        )}
        {days.map((d, i) =>
          d.spend > 0 ? (
            <rect
              key={d.day}
              x={x(i) - barWidth / 2}
              y={BAR_TOP + BAR_H - (BAR_H * d.spend) / maxSpend}
              width={barWidth}
              height={(BAR_H * d.spend) / maxSpend}
              rx={2}
              className="fill-border-strong"
            >
              <title>{`${formatDayMonth(d.day)} : ${t.euros(d.spend)}`}</title>
            </rect>
          ) : null,
        )}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={BAR_TOP + BAR_H}
          y2={BAR_TOP + BAR_H}
          className="stroke-border"
          strokeWidth={1}
        />
        {ticks.map((day) => (
          <text
            key={day}
            x={x(day - 1)}
            y={H - 1}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px] tabular-nums"
          >
            {day}
          </text>
        ))}
      </svg>
    </div>
  );
}
