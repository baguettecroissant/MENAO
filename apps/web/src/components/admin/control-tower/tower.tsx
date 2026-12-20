"use client";

import {
  OTHER_SECTOR,
  TOWER,
  adSyncErrorKind,
  buildTower,
  type Tower,
  type TowerActionKind,
  type TowerInput,
} from "@menao/core";
import {
  ArrowRight,
  CirclePause,
  CirclePlay,
  type LucideIcon,
  PenLine,
  Plus,
  Scissors,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { PillTabs } from "@/components/admin/admin-tabs";
import { FilterChips } from "@/components/admin/list-controls";
import { Alert, Card, CardTitle, StatusBadge, TextLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ArtisansTab } from "./artisans";
import { CampaignForm, SpendForm, SyncNowForm, TowerSettingsForm } from "./forms";
import { JobSizeTab } from "./job-size";
import type { TowerSync } from "@/lib/admin/control-tower";
import type { JobSizeView } from "@/lib/admin/job-size";
import { sectorName, towerActionText, tradeLabel } from "@/lib/admin/control-tower-text";
import { CampaignCard, CellPanel, TowerCurve, TowerGrid, type TowerLinks } from "./parts";

const t = fr.admin.tower;
const months = fr.admin.leads;

export type TowerView = {
  input: TowerInput;
  /** État du relevé Meta ; null tant qu'aucun relevé n'a été tenté (ADR 0424). */
  sync: TowerSync | null;
  /** Taille des demandes (F-334, ADR 0517) ; null si indisponible. */
  jobSize?: JobSizeView | null;
  /** Mois proposés, du plus récent au plus ancien. */
  months: string[];
  /** `AAAA-MM` d'un mois passé, null pour le mois en cours. */
  monthParam: string | null;
  siteUrl: string;
};

const ACTION_ICON: Record<TowerActionKind, LucideIcon> = {
  couper: Scissors,
  creer: Plus,
  activer: CirclePlay,
  monter: TrendingUp,
  saisir: PenLine,
  baisser: TrendingDown,
  pause: CirclePause,
};
const ACTION_TONE: Record<TowerActionKind, string> = {
  couper: "bg-danger-soft text-danger",
  creer: "bg-warning-soft text-warning",
  activer: "bg-warning-soft text-warning",
  monter: "bg-warning-soft text-warning",
  saisir: "bg-background text-muted-foreground",
  baisser: "bg-primary-soft text-primary-strong",
  pause: "bg-success-soft text-success",
};
const MAX_ACTIONS = 6;

/** Chiffre clé : grande valeur, précision, et une barre quand le chiffre est une part. */
function Kpi({
  label,
  value,
  hint,
  share,
  mark,
  tone = "bg-primary",
}: {
  label: string;
  value: ReactNode;
  hint: string;
  /** Part remplie de la barre (0 à 1). */
  share?: number;
  /** Repère sur la barre (0 à 1). */
  mark?: number;
  tone?: string;
}) {
  return (
    <div className="flex flex-col gap-2 bg-surface px-5 py-4 sm:px-6 sm:py-5">
      <dt className="text-sm font-semibold text-label">{label}</dt>
      <dd className="font-display text-[1.75rem] leading-none font-bold tracking-tight tabular-nums sm:text-[2rem]">
        {value}
      </dd>
      {share !== undefined && (
        <dd aria-hidden="true" className="relative h-1.5 w-full rounded-full bg-background">
          <span
            className={`absolute inset-y-0 left-0 rounded-full ${tone}`}
            style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }}
          />
          {mark !== undefined && mark > 0 && mark < 1 && (
            <span
              className="absolute inset-y-[-3px] w-0.5 rounded-full bg-foreground/60"
              style={{ left: `${mark * 100}%` }}
            />
          )}
        </dd>
      )}
      <dd className="text-[0.8125rem] text-muted-foreground">{hint}</dd>
    </div>
  );
}

/**
 * Tour de contrôle des demandes (F-221, ADR 0420) : chiffres du mois, actions du jour, grille des
 * cases avec la fiche de la case ouverte, courbe du mois ; campagnes et réglages en onglets. La
 * case, l'onglet et la campagne ouverts sont dans l'adresse : aucun aller-retour avec le serveur.
 */
export function ControlTower({
  view,
  basePath = "/admin/tour-de-controle",
}: {
  view: TowerView;
  basePath?: string;
}) {
  const params = useSearchParams();
  const tower = useMemo(() => buildTower(view.input), [view.input]);
  const tab =
    params.get("vue") === "campagnes"
      ? "campagnes"
      : params.get("vue") === "reglages"
        ? "reglages"
        : params.get("vue") === "artisans"
          ? "artisans"
          : params.get("vue") === "taille"
            ? "taille"
            : "cases";

  const links: TowerLinks = useMemo(() => {
    const current = new URLSearchParams(params.toString());
    current.delete("fait");
    const href = (next: Record<string, string | null>) => {
      const query = new URLSearchParams(current);
      for (const [name, value] of Object.entries(next)) {
        if (value === null) query.delete(name);
        else query.set(name, value);
      }
      const text = query.toString();
      return text ? `${basePath}?${text}` : basePath;
    };
    return {
      href,
      back: current.toString(),
      siteUrl: view.siteUrl,
      artisanHref: (id: string) => `/admin/artisans/${id}`,
    };
  }, [params, basePath, view.siteUrl]);

  // Case ouverte : celle de l'adresse, sinon la première à traiter, sinon la plus en retard.
  const wanted = params.get("case");
  const selected =
    tower.cells.find((c) => c.key === wanted) ??
    tower.cells.find((c) => c.key === tower.actions[0]?.cell) ??
    [...tower.cells].sort((a, b) => b.behind - a.behind || b.tracked - a.tracked)[0] ??
    null;

  const { totals } = tower;
  const done = t.done[params.get("fait") ?? ""];
  const current = view.monthParam === null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
              {t.title}
            </h1>
            <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
          </div>
          <Link
            href={links.href({ vue: "reglages", campagne: null, nouvelle: null }) as Route}
            scroll={false}
            prefetch={false}
            className={`rounded-chip ${focusRing}`}
          >
            <StatusBadge tone={tower.priority ? "success" : "neutral"}>
              {tower.priority ? t.priorityOn : t.priorityOff}
            </StatusBadge>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillTabs
            label={t.tabs.label}
            current={tab}
            tabs={[
              {
                key: "cases",
                href: links.href({ vue: null, campagne: null, nouvelle: null }),
                label: t.tabs.cells,
                count: totals.cellsLate,
              },
              {
                key: "artisans",
                href: links.href({ vue: "artisans", campagne: null, nouvelle: null }),
                label: t.tabs.artisans,
                count: totals.late,
              },
              {
                key: "campagnes",
                href: links.href({ vue: "campagnes", campagne: null, nouvelle: null }),
                label: t.tabs.campaigns,
                count: tower.campaigns.length,
              },
              {
                key: "taille",
                href: links.href({ vue: "taille", campagne: null, nouvelle: null }),
                label: t.tabs.size,
                count: view.jobSize?.noMatch.length,
              },
              {
                key: "reglages",
                href: links.href({ vue: "reglages", campagne: null, nouvelle: null }),
                label: t.tabs.settings,
              },
            ]}
          />
          <FilterChips
            label={t.monthsLabel}
            items={view.months.map((month, i) => ({
              key: month,
              href: links.href({ mois: i === 0 ? null : month.slice(0, 7) }) as Route,
              label: i === 0 ? t.current : months.monthShort(month),
              active: month === tower.month,
            }))}
          />
        </div>
      </div>

      {done && <Alert tone="success">{done}</Alert>}
      {tower.closed && <Alert tone="info">{t.closedNote}</Alert>}

      <dl
        aria-label={t.kpis.label}
        className="grid gap-px overflow-hidden rounded-card border border-border bg-border shadow-card sm:grid-cols-2 xl:grid-cols-4"
      >
        <Kpi
          label={t.kpis.onTime}
          value={t.kpis.ratio(t.count(totals.onTime), t.count(totals.tracked))}
          hint={t.kpis.onTimeHint(totals.late, totals.unreachable)}
          share={totals.tracked > 0 ? totals.onTime / totals.tracked : 0}
          tone={totals.late === 0 ? "bg-success" : "bg-primary"}
        />
        <Kpi
          label={t.kpis.received}
          value={t.kpis.ratio(t.count(totals.received), t.count(totals.expected))}
          hint={t.kpis.receivedHint(t.count(totals.due), tower.closed)}
          share={totals.due > 0 ? totals.received / totals.due : 0}
          mark={totals.due > 0 && current ? totals.expected / totals.due : undefined}
          tone={totals.received >= totals.expected ? "bg-success" : "bg-warning"}
        />
        <Kpi
          label={t.kpis.budget}
          value={t.eurosRound(totals.spend)}
          hint={
            tower.closed
              ? t.kpis.budgetHintClosed(t.eurosRound(totals.cap))
              : t.kpis.budgetHint(
                  t.eurosRound(totals.cap),
                  t.euros(totals.advisedDaily),
                  t.euros(totals.dailyBudget),
                )
          }
          share={totals.cap > 0 ? totals.spend / totals.cap : 0}
        />
        <Kpi
          label={t.kpis.cost}
          value={
            <span
              className={
                totals.costPerRequest !== null && totals.costPerRequest > TOWER.maxRequestCost
                  ? "text-danger"
                  : ""
              }
            >
              {totals.costPerRequest === null ? t.kpis.none : t.euros(totals.costPerRequest)}
            </span>
          }
          hint={t.kpis.costHint(t.euros(tower.requestCost), totals.attributed)}
        />
      </dl>

      {tab === "cases" && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="flex min-w-0 flex-col gap-6">
            {!tower.closed && (
              <Card className="flex flex-col gap-4">
                <CardTitle title={t.actions.title} />
                {tower.actions.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ShieldCheck aria-hidden="true" className="size-4 text-success" />
                    {t.actions.none}
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {tower.actions.slice(0, MAX_ACTIONS).map((action) => {
                      const Icon = ACTION_ICON[action.kind];
                      return (
                        <li key={`${action.kind}:${action.cell}:${action.campaign ?? ""}`}>
                          <Link
                            href={
                              links.href({ case: action.cell, vue: null, campagne: null }) as Route
                            }
                            scroll={false}
                            prefetch={false}
                            className={`group flex items-center gap-3 py-2.5 ${focusRing} rounded-sm`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${ACTION_TONE[action.kind]}`}
                            >
                              <Icon className="size-4" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="text-sm font-semibold">
                                {tradeLabel(tower, action.trade)} · {sectorName(action.sector)}
                              </span>
                              <span className="text-sm text-muted-foreground">
                                {towerActionText(action, tower)}
                              </span>
                            </span>
                            {action.behind > 0 && (
                              <span className="hidden shrink-0 text-xs font-semibold text-warning tabular-nums sm:block">
                                {t.actions.behind(t.count(action.behind))}
                              </span>
                            )}
                            <ArrowRight
                              aria-hidden="true"
                              className="size-4 shrink-0 text-subtle-foreground transition-transform group-hover:translate-x-0.5"
                            />
                            <span className="sr-only">{t.actions.open}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {tower.actions.length > MAX_ACTIONS && (
                  <p className="text-xs text-muted-foreground">
                    {t.actions.more(tower.actions.length - MAX_ACTIONS)}
                  </p>
                )}
              </Card>
            )}

            <Card className="flex flex-col gap-4">
              <CardTitle title={t.grid.title} description={t.grid.lead} />
              <TowerGrid tower={tower} selected={selected?.key ?? null} links={links} />
            </Card>

            <Card className="flex flex-col gap-4">
              <CardTitle title={t.curve.title} description={t.curve.lead} />
              <TowerCurve tower={tower} />
            </Card>
          </div>

          <Card className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6.5rem)] xl:overflow-y-auto">
            {selected ? (
              <CellPanel tower={tower} cell={selected} links={links} />
            ) : (
              <p className="text-sm text-muted-foreground">{t.cell.none}</p>
            )}
          </Card>
        </div>
      )}

      {tab === "artisans" && <ArtisansTab tower={tower} links={links} />}

      {tab === "taille" && <JobSizeTab view={view.jobSize ?? null} />}

      {tab === "campagnes" && <CampaignsTab tower={tower} links={links} sync={view.sync} />}

      {tab === "reglages" && (
        <Card className="flex flex-col gap-5 lg:max-w-3xl">
          <CardTitle title={t.settings.title} description={t.settings.lead} />
          <TowerSettingsForm
            priority={tower.priority}
            spendCap={tower.spendCap}
            requestCost={tower.requestCost}
            localRadiusKm={tower.localRadiusKm}
            back={links.back}
          />
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            {t.settings.target(view.input.defaultTarget)}{" "}
            <TextLink href={"/admin/reglages#demandes" as Route}>{t.settings.targetLink}</TextLink>
          </p>
        </Card>
      )}
    </div>
  );
}

const SYNC_TONE = { ok: "success", erreur: "danger", non_configure: "neutral" } as const;

/**
 * Relevé automatique des dépenses chez Meta (F-225, ADR 0424) : état du dernier relevé, échec
 * expliqué, campagnes de Meta encore sans campagne ici, et relevé immédiat.
 */
function SyncCard({ sync, back }: { sync: TowerSync | null; back: string }) {
  const y = t.sync;
  const status = sync?.status ?? "non_configure";
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <CardTitle title={y.title} description={y.lead} />
        <span className="shrink-0">
          <StatusBadge tone={SYNC_TONE[status]}>{y.statuses[status]}</StatusBadge>
        </span>
      </div>
      {sync?.status === "ok" && sync.syncedAt && (
        <p className="text-sm">
          {y.last(y.at(sync.syncedAt))}{" "}
          <span className="text-muted-foreground">{y.counts(sync.campaigns, sync.days)}</span>
        </p>
      )}
      {sync?.status === "erreur" && (
        <div className="flex flex-col gap-1.5">
          <Alert tone="error">{y.failures[adSyncErrorKind(sync.error)]}</Alert>
          <p className="text-xs text-muted-foreground">
            {sync.error ? `${y.code(sync.error)} · ` : ""}
            {sync.syncedAt ? y.lastOk(y.at(sync.syncedAt)) : y.never}
          </p>
        </div>
      )}
      {sync?.status === "non_configure" && (
        <p className="text-sm text-muted-foreground">{y.notConfigured}</p>
      )}
      {!sync && <p className="text-sm text-muted-foreground">{y.notStarted}</p>}
      {sync?.status === "ok" && sync.unlinked.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-input border border-border p-3">
          <p className="text-sm font-semibold">{y.unlinkedTitle(sync.unlinked.length)}</p>
          <ul className="flex flex-col gap-1">
            {sync.unlinked.map((campaign) => (
              <li key={campaign.id} className="flex flex-col text-sm">
                <span className="break-words">{campaign.name || y.unnamed}</span>
                <span className="font-mono text-xs text-muted-foreground">{campaign.id}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{y.unlinkedHint}</p>
        </div>
      )}
      <SyncNowForm back={back} />
    </Card>
  );
}

/** Onglet « Campagnes » : toutes les campagnes, le relevé Meta, la saisie des dépenses. */
function CampaignsTab({
  tower,
  links,
  sync,
}: {
  tower: Tower;
  links: TowerLinks;
  sync: TowerSync | null;
}) {
  const params = useSearchParams();
  const c = t.campaigns;
  const editing = tower.campaigns.find((campaign) => campaign.id === params.get("campagne"));
  // Case proposée pour une nouvelle campagne : `<métier>:<secteur>`.
  const [presetTrade, presetSector] = (params.get("nouvelle") ?? "").split(":");
  const preset =
    presetTrade && tower.trades.some((trade) => trade.code === presetTrade)
      ? { trade: presetTrade, sector: Number(presetSector) || OTHER_SECTOR }
      : undefined;
  const yesterday = new Date(Date.parse(`${tower.today}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const open = tower.campaigns.filter(
    (campaign) => campaign.status === "active" || campaign.status === "en_pause",
  );
  // Les campagnes relevées chez Meta n'ont rien à saisir.
  const spendable = open.filter((campaign) => !campaign.auto);
  const byCell = [...tower.campaigns].sort(
    (a, b) =>
      tradeLabel(tower, a.trade).localeCompare(tradeLabel(tower, b.trade), "fr") ||
      a.sector - b.sector ||
      a.name.localeCompare(b.name, "fr"),
  );

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card className="flex flex-col gap-4">
          <CardTitle
            key={editing?.id ?? "nouvelle"}
            title={editing ? c.editTitle(editing.name) : c.newTitle}
            description={editing ? undefined : c.newLead}
          />
          <CampaignForm
            key={editing?.id ?? `nouvelle:${params.get("nouvelle") ?? ""}`}
            campaign={editing}
            preset={preset}
            trades={tower.trades}
            back={links.back}
            cancelHref={editing ? links.href({ campagne: null }) : undefined}
          />
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle title={c.title} description={c.lead} />
          {byCell.length === 0 ? (
            <p className="text-sm text-muted-foreground">{c.empty}</p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {byCell.map((campaign) => (
                <li key={campaign.id} className="flex flex-col gap-1.5">
                  <Link
                    href={
                      links.href({
                        case: `${campaign.trade}:${campaign.sector}`,
                        vue: null,
                        campagne: null,
                        nouvelle: null,
                      }) as Route
                    }
                    scroll={false}
                    prefetch={false}
                    className={`self-start text-xs font-semibold text-primary-strong hover:underline ${focusRing} rounded-sm`}
                  >
                    {tradeLabel(tower, campaign.trade)} · {sectorName(campaign.sector)}
                  </Link>
                  <ul>
                    <CampaignCard campaign={campaign} links={links} />
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="flex flex-col gap-6 xl:sticky xl:top-20">
        <SyncCard sync={sync} back={links.back} />
        {!tower.closed && (
          <Card className="flex flex-col gap-4">
            <CardTitle title={t.spend.title} description={t.spend.lead} />
            <SpendForm
              campaigns={spendable}
              defaultDay={yesterday >= tower.month ? yesterday : tower.today}
              maxDay={tower.today}
              back={links.back}
              empty={open.length > spendable.length ? t.spend.allAuto : t.spend.none}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
