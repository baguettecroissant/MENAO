"use client";

import {
  type LibrarySettings,
  formatCoefficient,
  formatEurosInput,
  parseCoefficient,
  parseEuros,
} from "@menao/core";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveMenaoRates } from "@/lib/artisan/library-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.library.catalogue.rates;

const field = `${inputClasses} min-h-11! bg-surface! text-right text-base font-semibold tabular-nums`;
const label = "flex min-w-0 flex-col gap-1.5 text-[0.8125rem] font-semibold text-label";

export type MenaoRates = {
  /** Réglages tels qu'ils sont tapés : les prix les suivent avant tout enregistrement. */
  settings: LibrarySettings;
  hour: string;
  coef: string;
  setHour: (value: string) => void;
  setCoef: (value: string) => void;
  /** Prix de l'heure et coefficient lisibles ; sinon les prix gardent les réglages enregistrés. */
  valid: boolean;
  changed: boolean;
};

/** Prix de l'heure et coefficient en cours de saisie, au-dessus des réglages enregistrés. */
export function useMenaoRates(saved: LibrarySettings): MenaoRates {
  const [typed, setTyped] = useState<{ hour?: string; coef?: string }>({});
  // Réglages enregistrés, d'ici ou d'ailleurs : ils reprennent la main sur ce qui était tapé.
  const [base, setBase] = useState(saved);
  if (base.hourPriceCents !== saved.hourPriceCents || base.supplyCoefBp !== saved.supplyCoefBp) {
    setBase(saved);
    setTyped({});
  }
  const hour =
    typed.hour ?? (saved.hourPriceCents === null ? "" : formatEurosInput(saved.hourPriceCents));
  const coef = typed.coef ?? formatCoefficient(saved.supplyCoefBp);
  const hourPriceCents = hour.trim() ? parseEuros(hour) : null;
  const supplyCoefBp = parseCoefficient(coef);
  const valid = supplyCoefBp !== null && (hour.trim() === "" || hourPriceCents !== null);
  const settings = useMemo(
    () => (valid && supplyCoefBp !== null ? { ...saved, hourPriceCents, supplyCoefBp } : saved),
    [saved, valid, hourPriceCents, supplyCoefBp],
  );
  return {
    settings,
    hour,
    coef,
    setHour: (value) => setTyped((now) => ({ ...now, hour: value })),
    setCoef: (value) => setTyped((now) => ({ ...now, coef: value })),
    valid,
    changed:
      settings.hourPriceCents !== saved.hourPriceCents ||
      settings.supplyCoefBp !== saved.supplyCoefBp,
  };
}

/**
 * Les deux réglages qui font tous les prix de la bibliothèque MENAO (F-378), à portée de main : on
 * change son prix de l'heure, toute la liste suit pendant la frappe, puis on enregistre.
 */
export function MenaoRatesBar({ rates, locked = false }: { rates: MenaoRates; locked?: boolean }) {
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    if (locked || saving || !rates.changed) return;
    if (!rates.valid) return setError(t.invalid);
    startSaving(async () => {
      const result = await reachServer(
        saveMenaoRates({
          hourPriceCents: rates.settings.hourPriceCents,
          supplyCoefBp: rates.settings.supplyCoefBp,
        }),
      );
      setError(result.ok ? null : result.error);
    });
  }

  return (
    <form
      aria-label={t.title}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${label} w-[8.5rem] max-sm:flex-1`}>
          {t.hour}
          <span className="relative">
            <input
              value={rates.hour}
              onChange={(event) => rates.setHour(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!rates.valid || undefined}
              className={`${field} pr-8`}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground"
            >
              €
            </span>
          </span>
        </label>
        <label className={`${label} w-[10.5rem] max-sm:flex-1`}>
          {t.coef}
          <span className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted-foreground"
            >
              ×
            </span>
            <input
              value={rates.coef}
              onChange={(event) => rates.setCoef(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!rates.valid || undefined}
              className={`${field} pl-8`}
            />
          </span>
        </label>
        {rates.changed && (
          <Button
            type="submit"
            size="md"
            block={false}
            disabled={saving || locked}
            className="max-sm:w-full"
          >
            {saving ? t.saving : t.save}
          </Button>
        )}
      </div>
      <p role="status" className="text-[0.8125rem] leading-snug text-muted-foreground empty:-mt-2">
        {!rates.valid
          ? t.invalid
          : rates.settings.hourPriceCents === null
            ? t.missing
            : rates.changed
              ? t.live
              : ""}
      </p>
      {error && <Alert tone="error">{error}</Alert>}
    </form>
  );
}
