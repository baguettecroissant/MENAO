"use client";

import { agentDay, type CashForecast } from "@menao/core";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { formatMonthName } from "@/lib/format";

const t = fr.proLive.cash;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
export const cashEuros = (cents: number) =>
  euros.format(Math.round(cents / 100)).replace("-", "\u2212\u202f");

const COLOR = { bon: "text-success", tendu: "text-warning", manque: "text-danger" };

/**
 * Le compte jour par jour (F-486) : une seule courbe, la ligne de zéro et le point le plus bas. Le
 * doigt, la souris ou les flèches du clavier donnent le montant d'un jour.
 */
export function CashChart({ forecast }: { forecast: CashForecast }) {
  const { days, low, tone, today } = forecast;
  const lowAt = days.findIndex((d) => d.on === low.on);
  const [at, setAt] = useState<number | null>(null);
  const last = days.length - 1;
  const top = Math.max(0, ...days.map((d) => d.cents));
  const bottom = Math.min(0, ...days.map((d) => d.cents));
  const span = Math.max(1, top - bottom);
  const x = (i: number) => (i / last) * 100;
  // Un peu d'air en haut et en bas : le trait ne se coupe pas au bord.
  const y = (cents: number) => 6 + ((top - cents) / span) * 88;
  // En marches : l'argent bouge d'un coup, le jour où il rentre ou sort.
  const path = days
    .map((d, i) => (i === 0 ? `M0 ${y(d.cents)}` : `H${x(i)}V${y(d.cents)}`))
    .join("");
  const index = at ?? lowAt;
  const shown = days[index] ?? low;
  const place = x(index);
  return (
    <div className={`flex flex-col gap-1.5 ${COLOR[tone]}`}>
      <div className="relative h-6 text-sm text-foreground" aria-hidden="true">
        <p
          className="absolute whitespace-nowrap"
          style={
            place > 50
              ? { right: `${100 - Math.min(100, place + 12)}%` }
              : { left: `${Math.max(0, place - 12)}%` }
          }
        >
          <b className={`tabular-nums ${shown.cents < 0 ? "text-danger" : ""}`}>
            {cashEuros(shown.cents)}
          </b>{" "}
          <span className="text-muted-foreground">{agentDay(shown.on, today)}</span>
        </p>
      </div>
      <div className="relative h-32 rounded-lg has-focus-visible:ring-4 has-focus-visible:ring-primary/20 @md:h-40">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full overflow-visible"
        >
          <path d={`${path}V${y(0)}H0Z`} fill="currentColor" opacity="0.12" />
          <line
            x1="0"
            x2="100"
            y1={y(0)}
            y2={y(0)}
            stroke="var(--color-border-strong)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          aria-hidden="true"
          className="absolute size-3.5 -translate-1/2 rounded-full border-[3px] border-surface bg-current shadow-card"
          style={{ left: `${place}%`, top: `${y(shown.cents)}%` }}
        />
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          aria-label={t.chartLabel}
          aria-valuetext={`${agentDay(shown.on, today)}, ${cashEuros(shown.cents)}`}
          onChange={(event) => setAt(Number(event.target.value))}
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const part = (event.clientX - box.left) / box.width;
            setAt(Math.min(last, Math.max(0, Math.round(part * last))));
          }}
          onPointerLeave={() => setAt(null)}
          className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
        />
      </div>
      <div aria-hidden="true" className="relative h-5 text-[0.8125rem] text-muted-foreground">
        {days.map((d, i) =>
          d.on.endsWith("-01") && i > 4 && i < last - 8 ? (
            <span key={d.on} className="absolute whitespace-nowrap" style={{ left: `${x(i)}%` }}>
              {formatMonthName(d.on.slice(0, 7))}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
