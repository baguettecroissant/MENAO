"use client";

import type { MoneyChartMonth, MonthAgainstPrevious } from "@menao/core";
import Link from "next/link";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { formatMonthName } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.proLive.money;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const VIEWS = ["collected", "margin"] as const;
type View = (typeof VIEWS)[number];

/**
 * L'argent mois par mois (F-454, ADR 0616) : douze barres, une seule série à la fois (encaissé ou
 * marge). Toucher une barre met son mois en grand ; au départ, le mois en cours. Les années passées
 * se choisissent quand il y en a.
 */
export function MoneyChart({
  months,
  against,
  previousMonth,
  year,
  years,
  yearHref,
  className = "",
}: {
  months: readonly MoneyChartMonth[];
  against: MonthAgainstPrevious;
  previousMonth: string;
  /** Année choisie ; null : les douze derniers mois. */
  year: number | null;
  years: readonly number[];
  yearHref: (year: number | null) => string;
  className?: string;
}) {
  const [view, setView] = useState<View>("collected");
  const [picked, setPicked] = useState<string | null>(null);
  const cents = (m: MoneyChartMonth) => (view === "margin" ? m.marginCents : m.collectedCents);
  const max = Math.max(1, ...months.map((m) => Math.abs(cents(m))));
  const total = months.reduce((sum, m) => sum + cents(m), 0);
  // À l'arrivée : le mois en cours ; dans une année passée, son dernier mois.
  const shown =
    months.find((m) => m.month === picked) ?? months.find((m) => m.current) ?? months.at(-1);
  if (!shown) return null;
  const name = formatMonthName(shown.month);
  const comparison =
    view === "collected" && shown.current && against
      ? against.kind === "depasse"
        ? fr.proLive.home.against.depasse(formatMonthName(previousMonth))
        : fr.proLive.home.against.en_cours(against.percent, formatMonthName(previousMonth))
      : null;
  return (
    <section
      aria-labelledby="argent-mois"
      className={`@container flex flex-col gap-5 rounded-card border border-border bg-surface px-4 py-5 shadow-card sm:px-6 sm:py-6 ${className}`}
    >
      <div className="flex flex-col gap-1">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <h2
            id="argent-mois"
            className="font-sans! text-[0.9375rem]! font-normal! tracking-normal! whitespace-nowrap text-label @md:text-base!"
          >
            {view === "margin" ? t.marginTitle(name) : t.collectedIn(name)}
          </h2>
          <div
            role="group"
            aria-label={t.viewsLabel}
            className="-mr-1 flex shrink-0 rounded-pill bg-background p-1 text-sm"
          >
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className="min-h-8 rounded-pill px-2.5 font-semibold text-label aria-pressed:bg-ink aria-pressed:text-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none @md:min-h-9 @md:px-3.5"
              >
                {t.views[v]}
              </button>
            ))}
          </div>
        </div>
        <p
          aria-live="polite"
          className={`font-display text-[2.25rem] leading-none font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums @md:text-[2.75rem] ${
            cents(shown) < 0 ? "text-danger" : ""
          }`}
        >
          {euros.format(cents(shown) / 100)}
        </p>
        <p className="pt-1 text-sm text-muted-foreground">
          {comparison && (
            <span
              className={`font-semibold ${against?.kind === "depasse" ? "text-success" : "text-primary-strong"}`}
            >
              {comparison}
            </span>
          )}
          {/* Carte étroite : une seule précision, la comparaison d'abord. */}
          <span className={comparison ? "@max-md:hidden" : ""}>
            {comparison && " · "}
            {t.periodTotal(roundEuros.format(Math.round(total / 100)), year)}
          </span>
        </p>
      </div>
      <ul className="grid grid-cols-12 gap-1.5 @md:gap-3">
        {months.map((m) => {
          const on = m.month === shown.month;
          const value = cents(m);
          return (
            <li key={m.month}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={t.bar(formatMonthName(m.month), euros.format(value / 100))}
                onClick={() => setPicked(m.month)}
                className="group flex w-full flex-col items-center gap-2 rounded-lg focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <span className="flex h-20 w-full items-end @md:h-36 @3xl:h-44">
                  <span
                    className={`w-full rounded-t-lg rounded-b-[0.1875rem] motion-safe:transition-[height,background-color] motion-safe:duration-300 ${
                      on
                        ? value < 0
                          ? "bg-danger"
                          : "bg-primary"
                        : value < 0
                          ? "bg-danger-soft group-hover:bg-danger/40"
                          : "bg-primary-soft group-hover:bg-primary/40"
                    }`}
                    style={{ height: `max(0.375rem, ${(Math.abs(value) / max) * 100}%)` }}
                  />
                </span>
                <span
                  aria-hidden="true"
                  className={`text-[0.8125rem] ${on ? "font-bold text-foreground" : "text-muted-foreground"}`}
                >
                  {formatMonthName(m.month).charAt(0).toUpperCase()}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {years.length > 1 && (
        <nav
          aria-label={fr.pro.dashboard.activity.revenue.years}
          className="flex flex-wrap gap-1.5"
        >
          {[null, ...years].map((y) => (
            <Link
              key={y ?? "recent"}
              href={yearHref(y) as AnyRoute}
              scroll={false}
              aria-current={y === year ? "page" : undefined}
              className="inline-flex min-h-9 items-center rounded-pill px-3 text-sm text-muted-foreground hover:bg-background aria-[current=page]:bg-background aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {y ?? t.lastMonths}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
