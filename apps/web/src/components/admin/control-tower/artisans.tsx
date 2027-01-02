"use client";

import type { Tower, TowerArtisan } from "@menao/core";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FilterChips } from "@/components/admin/list-controls";
import { Card, CardTitle, StatusBadge, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sectorName, tradeLabel } from "@/lib/admin/control-tower-text";
import { formatDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import type { TowerLinks } from "./parts";

const t = fr.admin.tower;
const a = t.artisans;

const FILTERS = ["tous", "retard", "heure", "atteint", "injoignable"] as const;
type Filter = (typeof FILTERS)[number];

type State = "retard" | "heure" | "atteint" | "injoignable" | "hors_suivi";

function stateOf(artisan: TowerArtisan): State {
  if (!artisan.reachable) return "injoignable";
  if (artisan.progress.target === null) return "hors_suivi";
  if (artisan.late) return "retard";
  return artisan.progress.status === "atteint" ? "atteint" : "heure";
}

const STATE_TONE = {
  retard: "warning",
  heure: "primary",
  atteint: "success",
  injoignable: "neutral",
  hors_suivi: "neutral",
} as const;
const STATE_FILL: Record<State, string> = {
  retard: "bg-warning",
  heure: "bg-primary",
  atteint: "bg-success",
  injoignable: "bg-border-strong",
  hors_suivi: "bg-border-strong",
};
// Répartition : de « aucune demande » (rouge) à « 4 et plus » (vert).
const BUCKET_FILL = ["bg-danger", "bg-warning", "bg-warning", "bg-primary", "bg-success"];

const pct = (value: number, scale: number) =>
  `${Math.max(0, Math.min(100, (100 * value) / Math.max(scale, 1)))}%`;

/**
 * Onglet « Artisans » de la tour de contrôle : combien de demandes chaque artisan a reçues ce
 * mois-ci. En tête, la répartition des artisans suivis (aucune demande, 1, 2, 3, 4 et plus) ; puis
 * tous les artisans, le moins servi en premier, avec leur objectif, le rythme attendu, les 30
 * derniers jours et la dernière demande.
 */
export function ArtisansTab({ tower, links }: { tower: Tower; links: TowerLinks }) {
  const params = useSearchParams();
  const wanted = params.get("filtre");
  const filter: Filter = FILTERS.find((f) => f === wanted) ?? "tous";
  const tracked = tower.artisans.filter((x) => x.tracked);
  const buckets = [0, 1, 2, 3, 4].map(
    (n) => tracked.filter((x) => (n === 4 ? x.receivedTotal >= 4 : x.receivedTotal === n)).length,
  );
  const top = Math.max(...buckets, 1);
  const count = (f: Filter) =>
    f === "tous" ? tower.artisans.length : tower.artisans.filter((x) => stateOf(x) === f).length;
  const rows = tower.artisans.filter((x) => filter === "tous" || stateOf(x) === filter);

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-5">
        <CardTitle title={a.distributionTitle} description={a.distributionLead(tracked.length)} />
        <ol className="grid grid-cols-5 items-end gap-3 sm:gap-4">
          {buckets.map((n, i) => (
            <li key={i} className="flex flex-col gap-2">
              <span className="flex h-28 items-end" aria-hidden="true">
                <span
                  className={`w-full rounded-t-[10px] ${BUCKET_FILL[i]} ${n === 0 ? "opacity-30" : ""}`}
                  style={{ height: n === 0 ? "4px" : pct(n, top) }}
                />
              </span>
              <span className="flex flex-col border-t border-border pt-2">
                <span className="font-display text-[1.75rem] leading-none font-bold tabular-nums">
                  {n}
                </span>
                <span className="text-xs text-muted-foreground">{a.bucket(i)}</span>
                <span className="text-xs text-subtle-foreground tabular-nums">
                  {a.share(tracked.length ? Math.round((100 * n) / tracked.length) : 0)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="flex min-w-0 flex-col gap-4">
        <CardTitle title={a.title} description={a.lead} />
        <FilterChips
          label={a.filtersLabel}
          items={FILTERS.map((f) => ({
            key: f,
            href: links.href({ filtre: f === "tous" ? null : f }) as AnyRoute,
            label: a.filters[f],
            count: count(f),
            active: f === filter,
          }))}
        />
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{a.empty}</p>
        ) : (
          <div className="overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                  {(
                    [
                      a.columns.artisan,
                      a.columns.cell,
                      a.columns.received,
                      a.columns.recent,
                      a.columns.last,
                      a.columns.trial,
                      a.columns.state,
                    ] as const
                  ).map((label) => (
                    <th key={label} scope="col" className="px-3 py-2.5 font-semibold first:pl-0">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((artisan) => (
                  <ArtisanLine key={artisan.id} artisan={artisan} tower={tower} links={links} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function ArtisanLine({
  artisan,
  tower,
  links,
}: {
  artisan: TowerArtisan;
  tower: Tower;
  links: TowerLinks;
}) {
  const state = stateOf(artisan);
  const target = artisan.progress.target ?? 0;
  const scale = Math.max(target, artisan.receivedTotal, 1);
  const href = links.artisanHref(artisan.id);
  const reason = artisan.paused
    ? t.cell.paused
    : artisan.absent
      ? t.cell.absent
      : !artisan.visible
        ? t.cell.hidden
        : null;
  return (
    <tr className="align-top">
      <th scope="row" className="py-3 pr-3 font-normal">
        {href ? (
          <Link
            href={href as AnyRoute}
            prefetch={false}
            className={`font-semibold hover:underline ${focusRing} rounded-sm`}
          >
            {artisan.name}
          </Link>
        ) : (
          <span className="font-semibold">{artisan.name}</span>
        )}
        {artisan.city && (
          <span className="block text-xs text-muted-foreground">{artisan.city}</span>
        )}
      </th>
      <td className="px-3 py-3">
        <span className="block">
          {artisan.trades.map((code) => tradeLabel(tower, code)).join(", ")}
        </span>
        <span className="block text-xs text-muted-foreground">{sectorName(artisan.sector)}</span>
      </td>
      <td className="px-3 py-3">
        <span className="flex min-w-[11rem] flex-col gap-1.5">
          <span className="flex items-baseline gap-2">
            <span className="font-semibold tabular-nums">
              {artisan.progress.target === null
                ? artisan.receivedTotal
                : t.cell.progress(artisan.receivedTotal, target)}
            </span>
            {artisan.direct > 0 && (
              <span className="text-xs text-muted-foreground">{t.cell.direct(artisan.direct)}</span>
            )}
          </span>
          {artisan.progress.target !== null && (
            <span
              aria-hidden="true"
              className="relative h-2 w-full overflow-hidden rounded-full bg-background"
            >
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${STATE_FILL[state]}`}
                style={{ width: pct(artisan.receivedTotal, scale) }}
              />
              {!artisan.progress.closed && artisan.expected > 0 && artisan.expected < target && (
                <span
                  className="absolute inset-y-[-2px] w-0.5 bg-foreground/50"
                  style={{ left: pct(artisan.expected, scale) }}
                />
              )}
            </span>
          )}
          {artisan.tracked && !artisan.progress.closed && state !== "atteint" && (
            <span className="text-xs text-muted-foreground">
              {t.cell.expected(artisan.expected)}
            </span>
          )}
        </span>
      </td>
      <td className="px-3 py-3 tabular-nums">{artisan.received30}</td>
      <td className="px-3 py-3 whitespace-nowrap">
        {artisan.last ? formatDayMonth(artisan.last) : a.never}
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        {artisan.trial
          ? artisan.trialEnd
            ? a.trialUntil(formatDayMonth(artisan.trialEnd))
            : t.cell.trial
          : a.subscribed}
      </td>
      <td className="py-3 pl-3">
        <span className="flex flex-col items-start gap-1">
          <StatusBadge tone={STATE_TONE[state]}>{a.states[state]}</StatusBadge>
          {reason && <span className="text-xs text-muted-foreground">{reason}</span>}
        </span>
      </td>
    </tr>
  );
}
