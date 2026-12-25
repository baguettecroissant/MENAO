"use client";

import { belowMarginAlert, formatRateBp, type quoteMargin } from "@menao/core";
import { EyeOff } from "lucide-react";
import { fr } from "@/i18n/fr";
import { money } from "./quote-ui";

const t = fr.pro.quote.library;

/** Haut de la jauge de marge : 40 %, ou plus si la marge ou le seuil dépassent. */
const GAUGE_MAX_BP = 4000;

/**
 * « Votre marge » (ADR 0294, maquette du lot 36) : pour l'artisan seul, sur les lignes dont le
 * coût est connu ; jauge de 0 à 40 % (ou jusqu'à la marge si elle dépasse, libellé compris) avec le
 * seuil de l'artisan, lignes sans coût à compléter.
 */
export function MarginPanel({
  margin,
  alertBp,
  onAddCost,
}: {
  margin: ReturnType<typeof quoteMargin>;
  alertBp: number | null;
  onAddCost: () => void;
}) {
  const below = belowMarginAlert(margin.markupBp, alertBp);
  const top = Math.max(GAUGE_MAX_BP, alertBp ?? 0, margin.markupBp ?? 0);
  const at = (bp: number) => `${Math.min(100, Math.max(0, (bp / top) * 100))}%`;
  const missing = margin.lines - margin.counted;
  const tone =
    margin.markupBp !== null && margin.markupBp < 0
      ? { text: "text-danger", bar: "bg-danger" }
      : below
        ? { text: "text-warning", bar: "bg-warning" }
        : { text: "text-success", bar: "bg-success" };
  const addCost = missing > 0 && (
    <button
      type="button"
      onClick={onAddCost}
      className="rounded-md font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      {t.addCost}
    </button>
  );
  return (
    <section
      aria-label={t.marginTitle}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t.marginTitle}</h2>
        <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground">
          <EyeOff aria-hidden="true" className="size-4" />
          {t.private}
        </span>
      </div>
      {margin.marginCents === null || margin.markupBp === null ? (
        <p className="text-sm text-muted-foreground">
          {missing > 0 ? t.withoutCost(missing) : t.none} {addCost}
        </p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="font-display text-[2rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
              {money(margin.marginCents)}
            </span>
            <span className={`text-base font-bold ${tone.text}`}>
              {formatRateBp(margin.markupBp)}
            </span>
          </p>
          <div className="flex flex-col gap-1.5">
            <div
              role="meter"
              aria-label={t.gaugeLabel(formatRateBp(top))}
              aria-valuemin={0}
              aria-valuemax={top / 100}
              aria-valuenow={Math.max(0, margin.markupBp) / 100}
              className="relative h-2.5 rounded-full bg-border/70"
            >
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${tone.bar}`}
                style={{ width: at(Math.max(0, margin.markupBp)) }}
              />
              {alertBp !== null && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                  style={{ left: at(alertBp) }}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>0{"\u00a0"}%</span>
              {alertBp !== null && <span>{t.gaugeThreshold(formatRateBp(alertBp))}</span>}
              <span>{formatRateBp(top)}</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {t.counted(margin.counted, margin.lines)}
            {missing > 0 && (
              <>
                {" "}
                {t.withoutCost(missing)} {addCost}
              </>
            )}
          </p>
          {below && alertBp !== null && (
            <p
              role="alert"
              className="rounded-input bg-warning-soft px-3 py-2 text-[0.8125rem] text-warning"
            >
              {t.below(formatRateBp(margin.markupBp), formatRateBp(alertBp))}
            </p>
          )}
        </>
      )}
    </section>
  );
}
