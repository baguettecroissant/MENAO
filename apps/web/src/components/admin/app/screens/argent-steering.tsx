"use client";

import { marketFunnel, marketTotals } from "@menao/core";
import { useState } from "react";
import { LeadTable, type PlanLimitRow } from "@/components/admin/lead-targets";
import { FilterChips, SearchForm, listHref } from "@/components/admin/list-controls";
import { MarketMap } from "@/components/admin/market-map";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import { SettingsLink } from "@/components/admin/settings";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { MARKET_PERIODS } from "@/lib/admin/market";
import { useAdminView } from "../use-admin-view";

/**
 * Pilotage des artisans, affiché par le navigateur (navigation sans serveur, ADR 0419) :
 * objectifs de demandes et marché.
 */

const count = (n: number) => n.toLocaleString("fr-FR");

// ---------------------------------------------------------------------------
// Objectifs de demandes
// ---------------------------------------------------------------------------

const LEADS_PATH = "/admin/objectifs";

/**
 * Objectifs de demandes (F-131, ADR 0282) : pour chaque artisan validé, les demandes reçues du
 * mois face à son objectif, le rythme attendu à date, les 6 derniers mois et la cause probable
 * d'un manque. Les plus en difficulté d'abord.
 */
export function LeadTargetsScreen() {
  const t = fr.admin.leads;
  const { data, isPlaceholderData } = useAdminView("objectifs");
  if (data === undefined) return <PageLoading inMain />;

  if (data === null) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <Alert tone="error">{t.unavailable}</Alert>
      </div>
    );
  }

  const { filter, query, current, month, monthParam, summary: s, rows } = data;
  const planLimits = new Map<string, PlanLimitRow>(
    data.planLimits.map((u) => [
      u.artisanId,
      { plan: u.plan, limit: u.limit, received: u.received },
    ]),
  );
  const href = (next: { statut?: string; mois?: string | null }) =>
    listHref(LEADS_PATH, {
      statut: (next.statut ?? filter) === "tous" ? null : (next.statut ?? filter),
      mois: next.mois === undefined ? monthParam : next.mois,
      q: query,
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
      </div>

      <FilterChips
        label={t.monthsLabel}
        items={data.months.map((m, i) => ({
          key: m,
          href: href({ mois: i === 0 ? null : m.slice(0, 7) }),
          label: i === 0 ? t.current : t.month(m),
          active: m === month,
        }))}
      />

      <SummaryTiles label={t.month(month)}>
        <SummaryTile
          label={t.summary.followed}
          value={count(s.followed)}
          hint={t.summary.followedHint(data.defaultTarget)}
        />
        <SummaryTile label={t.summary.reached} value={count(s.reached)} />
        {current ? (
          <>
            <SummaryTile label={t.summary.onTrack} value={count(s.onTrack)} />
            <SummaryTile
              label={t.summary.late}
              value={count(s.late)}
              hint={t.summary.lateHint}
              tone={s.late > 0 ? "warning" : "default"}
            />
          </>
        ) : (
          <>
            <SummaryTile
              label={t.summary.missed}
              value={count(s.missed)}
              tone={s.missed > 0 ? "danger" : "default"}
            />
            <SummaryTile
              label={t.summary.rate}
              value={s.rate === null ? "—" : fr.review.percent(s.rate)}
            />
          </>
        )}
        <SummaryTile
          label={t.summary.zero}
          value={count(s.zero)}
          tone={s.zero > 0 ? "danger" : "default"}
        />
        <SummaryTile
          label={t.summary.twoMonths}
          value={count(s.twoMonths)}
          hint={t.summary.twoMonthsHint}
          tone={s.twoMonths > 0 ? "danger" : "default"}
        />
        <SummaryTile
          label={t.summary.requests}
          value={count(s.received)}
          hint={s.direct > 0 ? t.summary.requestsHint(s.direct) : undefined}
        />
        <SummaryTile
          label={t.summary.noSearch}
          value={count(s.noSearch)}
          hint={t.summary.noSearchHint}
          tone={s.noSearch > 0 ? "warning" : "default"}
        />
      </SummaryTiles>

      <SearchForm
        action={LEADS_PATH}
        label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        query={query}
        keep={{ statut: filter === "tous" ? null : filter, mois: monthParam }}
      />
      <FilterChips
        label={t.filtersLabel}
        items={data.chips.map(({ key, count: n }) => ({
          key,
          href: href({ statut: key }),
          label: t.filters[key],
          count: n,
          active: key === filter,
        }))}
      />

      <Card
        className={`flex flex-col gap-4 ${isPlaceholderData ? "opacity-60 transition-opacity" : ""}`}
        aria-busy={isPlaceholderData || undefined}
      >
        <p className="text-sm text-muted-foreground" role="status">
          {t.results(rows.length)}
        </p>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : (
          <LeadTable rows={rows} planLimits={planLimits} />
        )}
      </Card>

      {/* Objectif par défaut rangé dans les Réglages (ADR 0284) : résumé et lien. */}
      <SettingsLink
        section="demandes"
        title={t.settings.title}
        summary={fr.admin.settingsPage.summaries.leads(data.defaultTarget)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Marché
// ---------------------------------------------------------------------------

const MARKET_PATH = "/admin/marche";
const FUNNEL_ROWS = 40;

/**
 * Marché (ADR 0181) : les artisans de MENAO sur une carte, la demande des particuliers par commune
 * et l'entonnoir recherches → résultats → demandes, avec les communes où il faut recruter.
 */
export function MarketScreen() {
  const t = fr.admin.market;
  const { data: market, isPlaceholderData } = useAdminView("marche");
  // « Maintenant » de la carte, fixé à l'ouverture de l'écran (comme la page du serveur).
  const [now] = useState(() => Date.now());
  if (market === undefined) return <PageLoading inMain />;
  const days = market.days;
  const funnel = marketFunnel(market.demand);
  const totals = marketTotals(market.artisans, funnel);
  const tradeLabel = (code: string | null) =>
    code ? (market.trades.find((tr) => tr.code === code)?.label ?? code) : t.funnel.unknownTrade;
  const withoutPosition = market.artisans.filter((a) => a.lon === null || a.lat === null).length;

  const figures = [
    { label: t.figures.valides, value: count(totals.valides) },
    { label: t.figures.enCours, value: count(totals.enCours) },
    { label: t.figures.recherches(days), value: count(totals.recherches) },
    { label: t.figures.demandes, value: count(totals.demandes) },
    {
      label: t.figures.taux,
      value: totals.tauxDemandes === null ? "—" : `${totals.tauxDemandes} %`,
    },
    { label: t.figures.aRecruter, value: count(totals.aRecruter), alert: totals.aRecruter > 0 },
  ];

  return (
    <div
      className={`flex flex-col gap-6 ${isPlaceholderData ? "opacity-60 transition-opacity" : ""}`}
      aria-busy={isPlaceholderData || undefined}
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
      </div>

      <FilterChips
        label={t.periodLabel}
        items={MARKET_PERIODS.map((period) => ({
          key: String(period),
          href: listHref(MARKET_PATH, { periode: period === 90 ? null : period }),
          label: t.periods[period],
          active: period === days,
        }))}
      />

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {figures.map((figure) => (
          <Card key={figure.label} className="flex flex-col gap-1 !p-4">
            <dt className="text-xs text-muted-foreground">{figure.label}</dt>
            <dd
              className={`text-2xl font-medium tabular-nums ${figure.alert ? "text-warning" : ""}`}
            >
              {figure.value}
            </dd>
          </Card>
        ))}
      </dl>

      <Card className="flex flex-col gap-3">
        <MarketMap
          artisans={market.artisans}
          demand={market.demand}
          trades={market.trades}
          today={now}
        />
        {(withoutPosition > 0 || market.withoutCommune > 0) && (
          <p className="text-xs text-muted-foreground">
            {[
              withoutPosition > 0 ? t.map.noPosition(withoutPosition) : null,
              market.withoutCommune > 0 ? t.funnel.unplaced(market.withoutCommune) : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">{t.funnel.title}</h2>
          <p className="text-sm text-muted-foreground">{t.funnel.intro}</p>
        </div>
        {funnel.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.funnel.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[40rem] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 font-medium">{t.funnel.commune}</th>
                  <th className="py-2 pr-3 font-medium">{t.funnel.trade}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t.funnel.searches}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t.funnel.results}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t.funnel.requests}</th>
                  <th className="py-2 text-right font-medium">{t.funnel.coverage}</th>
                </tr>
              </thead>
              <tbody>
                {funnel.slice(0, FUNNEL_ROWS).map((row) => (
                  <tr
                    key={`${row.code_insee}-${row.metier ?? ""}`}
                    className="border-b border-border last:border-0"
                  >
                    <td className="py-2 pr-3">{row.ville ?? row.code_insee}</td>
                    <td className="py-2 pr-3">{tradeLabel(row.metier)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{count(row.recherches)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{count(row.resultats)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{count(row.demandes)}</td>
                    <td className="py-2 text-right">
                      {row.aRecruter ? (
                        <span className="inline-flex rounded-pill bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">
                          {t.funnel.toRecruit}
                        </span>
                      ) : (
                        <span className="tabular-nums">
                          {t.funnel.covered(row.couverture, row.couverture_large)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
