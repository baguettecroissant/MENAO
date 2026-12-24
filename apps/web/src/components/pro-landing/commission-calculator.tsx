"use client";

import { commissionComparison } from "@menao/core";
import { useId, useState, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import "./landing.css";
import { Rolling } from "./rolling";

const t = fr.pro.landing.commission.calculator;
const currency = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
// Espace insécable pleine : l'espace fine des milliers disparaît dans les grands chiffres serrés.
const euros = (value: number) => currency.format(value).replace(/\u202f/g, "\u00a0");

/** Réglage : libellé, valeur en grand et curseur dont la piste se remplit. */
function Setting({
  label,
  value,
  shown,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <div className="flex items-end justify-between gap-4">
        <label htmlFor={id} className="text-[0.9375rem] leading-snug text-balance text-label">
          {label}
        </label>
        <output
          htmlFor={id}
          className="shrink-0 font-display text-[1.75rem] leading-none font-bold tracking-[-0.03em] tabular-nums"
        >
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="pl-range w-full"
        style={{ "--fill": String(((value - min) / (max - min)) * 100) } as CSSProperties}
      />
    </div>
  );
}

/**
 * « Ce que vous coûterait une commission » : montant mensuel de chantiers et taux choisis par
 * l'artisan, comparés à l'abonnement Base (calcul : commissionComparison, @menao/core).
 */
export function CommissionCalculator({ subscriptionCents }: { subscriptionCents: number }) {
  const [revenue, setRevenue] = useState(8000);
  const [rate, setRate] = useState(15);
  const { commissionCents, monthlySavingCents, yearlySavingCents } = commissionComparison({
    monthlyRevenueCents: revenue * 100,
    commissionRateBp: rate * 100,
    subscriptionCents,
  });
  const max = Math.max(commissionCents, subscriptionCents, 1);
  const monthly = euros(monthlySavingCents / 100);
  const [before, after] = t.saving(monthly, euros(yearlySavingCents / 100)).split(monthly) as [
    string,
    string,
  ];

  return (
    <div className="flex flex-col overflow-hidden rounded-[2rem] bg-surface text-foreground shadow-raised">
      <div className="flex flex-col gap-7 p-6 sm:p-10">
        <h3 className="text-[1.375rem] leading-tight font-bold tracking-[-0.02em]">{t.title}</h3>
        <div className="flex flex-col gap-5">
          <Setting
            label={t.revenue}
            value={revenue}
            shown={euros(revenue)}
            min={1000}
            max={50000}
            step={500}
            onChange={setRevenue}
          />
          <Setting
            label={t.rate}
            value={rate}
            shown={`${rate}\u00a0%`}
            min={5}
            max={25}
            step={1}
            onChange={setRate}
          />
        </div>
        <dl className="flex flex-col gap-5">
          {[
            { label: t.commission, cents: commissionCents, bar: "bg-[#e4572e]" },
            { label: t.menao, cents: subscriptionCents, bar: "bg-primary" },
          ].map((row) => (
            // Un groupe = dt + dd (HTML : seuls dt et dd sont admis dans le div d'un dl).
            <div key={row.label} className="flex flex-col gap-2">
              <dt className="text-[0.9375rem] text-label">{row.label}</dt>
              <dd className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`h-11 min-w-2 rounded-xl transition-[width] duration-500 ease-out ${row.bar}`}
                  style={{ width: `${(row.cents / max) * 58}%` }}
                />
                <span className="flex flex-col leading-none whitespace-nowrap">
                  <Rolling
                    value={euros(row.cents / 100)}
                    className="font-display text-[1.625rem] leading-none font-bold tracking-[-0.03em]"
                  />
                  <span className="text-[0.8125rem] text-muted-foreground">{t.perMonth}</span>
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p
        aria-live="polite"
        className={`px-6 py-6 font-display text-xl leading-snug font-semibold tracking-[-0.015em] text-pretty sm:px-10 sm:text-[1.625rem] sm:leading-[1.2] ${
          monthlySavingCents > 0 ? "bg-primary-strong text-white" : "bg-background text-label"
        }`}
      >
        {monthlySavingCents > 0 ? (
          <>
            {before}
            <strong className="font-bold text-[#ffd15c]">{monthly}</strong>
            {after}
          </>
        ) : (
          t.noSaving
        )}
      </p>
      <p className="px-6 py-4 text-[0.8125rem] leading-relaxed text-muted-foreground sm:px-10">
        {t.note}
      </p>
    </div>
  );
}
