"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { PencilTick } from "@/components/pro-landing/plans/pencil";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { SearchInput, StepFooter, StepTitle, normalizeSearch } from "./signup-ui";

const t = fr.pro.signUp;

export type SignupTrade = { code: string; label: string };

/** Étape « métiers » : liste à cocher, avec une recherche. */
export function TradesStep({
  trades,
  selected,
  onChange,
  onNext,
  maxTrades = null,
  software = false,
}: {
  trades: SignupTrade[];
  selected: string[];
  onChange: (codes: string[]) => void;
  onNext: () => void;
  /** Limite de métiers de la formule de Base (ADR 0290) ; null : illimité. */
  maxTrades?: number | null;
  /** Logiciel seul (F-515) : la limite ne tient qu'à l'inscription. */
  software?: boolean;
}) {
  const full = maxTrades !== null && selected.length >= maxTrades;
  const over = maxTrades !== null && selected.length > maxTrades;
  const [query, setQuery] = useState("");
  const q = normalizeSearch(query);
  const visible = trades.filter((trade) => !q || normalizeSearch(trade.label).includes(q));

  function toggle(code: string) {
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  }

  return (
    <>
      <StepTitle title={t.trades.title} lead={t.trades.lead} />
      <SearchInput label={t.trades.search} value={query} onChange={setQuery} />
      <fieldset className="min-w-0">
        <legend className="sr-only">{t.trades.title}</legend>
        <ul className="su-trades">
          {visible.map((trade, i) => {
            const on = selected.includes(trade.code);
            return (
              <li key={trade.code}>
                <label className="su-trade">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={full && !on}
                    onChange={() => toggle(trade.code)}
                  />
                  <span aria-hidden="true" data-view="on" className="su-check">
                    {on && <PencilTick n={i} />}
                  </span>
                  {trade.label}
                </label>
              </li>
            );
          })}
        </ul>
        {visible.length === 0 && (
          <p className="rounded-input border border-border bg-surface p-4 text-[0.9375rem] text-muted-foreground">
            {t.trades.none(query)}
          </p>
        )}
      </fieldset>
      {maxTrades !== null && (
        <p className={`text-sm ${over ? "text-danger" : "text-muted-foreground"}`} role="note">
          {(software ? t.trades.limitSoftware : t.trades.limit)(maxTrades)}
        </p>
      )}
      <StepFooter>
        <Button size="lg" onClick={onNext} disabled={selected.length === 0 || over}>
          {selected.length ? t.trades.continue(selected.length) : t.continue}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </StepFooter>
    </>
  );
}
