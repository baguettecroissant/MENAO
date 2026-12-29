"use client";

import { Info, Ruler } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { fr } from "@/i18n/fr";
import {
  JOB_STEPS,
  UNLIMITED_INDEX,
  excludedTenths,
  formatJobEuros,
  jobRangeEffect,
  stepCents,
  stepIndex,
  tickLabel,
  type JobRange,
  type JobRangePreview,
} from "@/lib/artisan/job-range";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.onboarding.trades.jobRange;

/** Demi-largeur de la poignée (26 px) : le curseur natif la garde dans la piste. */
const THUMB = 13;

/** Position horizontale d'un cran, alignée sur le centre de la poignée native. */
const at = (index: number) =>
  `calc(${THUMB}px + (100% - ${2 * THUMB}px) * ${index / UNLIMITED_INDEX})`;

const thumb =
  "pointer-events-none absolute inset-x-0 top-3 h-[26px] w-full appearance-none bg-transparent outline-none " +
  "[&::-webkit-slider-runnable-track]:h-[26px] [&::-webkit-slider-runnable-track]:bg-transparent " +
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-[26px] [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:shadow-[0_2px_6px_rgb(0_0_0/0.2)] " +
  "[&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:size-[26px] [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-surface [&::-moz-range-thumb]:shadow-[0_2px_6px_rgb(0_0_0/0.2)] " +
  "focus-visible:[&::-webkit-slider-thumb]:ring-4 focus-visible:[&::-webkit-slider-thumb]:ring-primary/30 focus-visible:[&::-moz-range-thumb]:ring-4 focus-visible:[&::-moz-range-thumb]:ring-primary/30";

/**
 * Taille de chantiers dans un formulaire (F-334, ADR 0517) : le curseur, ses champs `jobMinCents`
 * et `jobMaxCents` (vide : sans limite) et, si la zone compte assez de demandes, la part écartée.
 */
export function JobRangeSlider({ initial }: { initial: JobRange }) {
  const [range, setRange] = useState(initial);
  const [preview, setPreview] = useState<{ range: JobRange; value: JobRangePreview | null } | null>(
    null,
  );

  // Part des demandes de la zone écartées, relue un instant après le dernier mouvement.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const { data, error } = await createClient().rpc("artisan_job_range_preview", {
        p_min_cents: range.minCents,
        // Sans limite : null, accepté par la fonction (le type généré ne connaît pas null).
        p_max_cents: range.maxCents as number,
      });
      if (cancelled) return;
      setPreview({ range, value: error ? null : parsePreview(data) });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [range]);

  return (
    <>
      <input type="hidden" name="jobMinCents" value={range.minCents} />
      <input type="hidden" name="jobMaxCents" value={range.maxCents ?? ""} />
      <JobRangeControl
        range={range}
        onChange={setRange}
        tenths={preview?.range === range ? excludedTenths(preview.value) : null}
      />
    </>
  );
}

/**
 * Le curseur à deux poignées sur les crans du cœur, de 0 € à « sans limite » : deux curseurs
 * natifs superposés (clavier et lecteurs d'écran), la fourchette en clair et la phrase d'effet.
 * Aussi dans l'inscription, avant tout compte (F-473).
 */
export function JobRangeControl({
  range: value,
  onChange,
  tenths = null,
  bare = false,
}: {
  range: JobRange;
  onChange: (range: JobRange) => void;
  /** Part des demandes de la zone écartées, en dixièmes ; null : inconnue. */
  tenths?: number | null;
  /** Sans titre ni explication : la page les porte déjà. */
  bare?: boolean;
}) {
  const id = useId();
  const minIndex = Math.min(stepIndex(value.minCents), UNLIMITED_INDEX - 1);
  const maxIndex = Math.max(stepIndex(value.maxCents), minIndex + 1);
  const range: JobRange = { minCents: stepCents(minIndex) ?? 0, maxCents: stepCents(maxIndex) };
  const effect = jobRangeEffect(range);

  const ticks = [...JOB_STEPS, null];
  return (
    <section
      {...(bare ? { "aria-label": t.title } : { "aria-labelledby": `${id}-title` })}
      className="flex flex-col gap-2.5"
    >
      {!bare && (
        <>
          <span className="flex items-center gap-2">
            <span className="flex size-[34px] items-center justify-center rounded-[10px] bg-primary-softer text-primary-strong">
              <Ruler aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
            </span>
            <h2 id={`${id}-title`} className="text-[1.0625rem] font-bold tracking-tight">
              {t.title}
            </h2>
          </span>
          <p className="text-[0.84375rem] text-muted-foreground">{t.hint}</p>
        </>
      )}
      <p className="mt-1 flex flex-wrap items-baseline gap-1.5">
        <span className="text-[0.8125rem] text-muted-foreground">{t.from}</span>
        <b className="font-display text-2xl font-extrabold tracking-tight">
          {formatJobEuros(range.minCents)}
        </b>
        <span className="text-[0.8125rem] text-muted-foreground">{t.to}</span>
        <b className="font-display text-2xl font-extrabold tracking-tight">
          {formatJobEuros(range.maxCents)}
        </b>
      </p>
      <div className="relative h-[62px] w-full max-w-md">
        <span
          aria-hidden="true"
          className="absolute top-[22px] h-1.5 rounded-[3px] bg-border"
          style={{ left: THUMB, right: THUMB }}
        />
        <span
          aria-hidden="true"
          className="absolute top-[22px] h-1.5 rounded-[3px] bg-primary"
          style={{
            left: at(minIndex),
            width: `calc((100% - ${2 * THUMB}px) * ${(maxIndex - minIndex) / UNLIMITED_INDEX})`,
          }}
        />
        {ticks.map((step, i) => {
          const inside = i >= minIndex && i <= maxIndex;
          const edge = i === minIndex || i === maxIndex;
          return (
            <span key={step ?? "sans-limite"} aria-hidden="true">
              <span
                className={`absolute top-[30px] h-2 w-0.5 -translate-x-1/2 ${inside ? "bg-primary" : "bg-border-strong"}`}
                style={{ left: at(i) }}
              />
              <span
                className={`absolute top-[42px] w-9 -translate-x-1/2 text-center text-[0.65625rem] tabular-nums ${
                  edge
                    ? "font-bold text-foreground"
                    : inside
                      ? "font-medium text-foreground"
                      : "font-medium text-subtle-foreground"
                }`}
                style={{ left: at(i) }}
              >
                {tickLabel(step)}
              </span>
            </span>
          );
        })}
        <input
          type="range"
          min={0}
          max={UNLIMITED_INDEX}
          step={1}
          value={minIndex}
          aria-label={t.min}
          aria-valuetext={formatJobEuros(range.minCents)}
          onChange={(e) =>
            onChange({
              ...range,
              minCents: stepCents(Math.min(Number(e.target.value), maxIndex - 1)) ?? 0,
            })
          }
          className={thumb}
        />
        <input
          type="range"
          min={0}
          max={UNLIMITED_INDEX}
          step={1}
          value={maxIndex}
          aria-label={t.max}
          aria-valuetext={formatJobEuros(range.maxCents)}
          onChange={(e) =>
            onChange({
              ...range,
              maxCents: stepCents(Math.max(Number(e.target.value), minIndex + 1)),
            })
          }
          className={thumb}
        />
      </div>
      {(effect.small || effect.big) && (
        <p
          className="flex gap-2 rounded-[12px] bg-primary-softer px-3 py-2.5 text-[0.84375rem] leading-[1.4]"
          aria-live="polite"
        >
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-primary-strong"
            strokeWidth={2.2}
          />
          <span>
            {effect.small && (
              <>
                {effect.small[0]}
                <b>{effect.small[1]}</b>
                {effect.small[2]}{" "}
              </>
            )}
            {effect.big && <>{effect.big} </>}
            {tenths !== null && t.share(tenths)}
          </span>
        </p>
      )}
    </section>
  );
}

/** Réponse de artisan_job_range_preview, contrôlée ; null si inattendue. */
function parsePreview(data: unknown): JobRangePreview | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return null;
  const { total, excluded_small, excluded_big } = row as Record<string, unknown>;
  return typeof total === "number" &&
    typeof excluded_small === "number" &&
    typeof excluded_big === "number"
    ? { total, excluded_small, excluded_big }
    : null;
}
