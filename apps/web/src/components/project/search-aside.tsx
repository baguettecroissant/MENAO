"use client";

import { Check } from "lucide-react";
import { fr } from "@/i18n/fr";
import { useSearchBridge } from "./search-bridge";

const t = fr.search.page;

/**
 * Colonne de droite de la saisie (F-271, ADR 0467) : « Ce que MENAO comprend » (ce que la saisie
 * a compris en direct, sinon l'aperçu illustratif de l'exemple choisi) et « Essayez un exemple »
 * (sur ordinateur), qui remplit la saisie.
 */
export function SearchAside({ className = "" }: { className?: string }) {
  const bridge = useSearchBridge();
  const live = bridge?.understood ?? [];
  const index = bridge?.example ?? 0;
  const example = t.examples.items[index] ?? t.examples.items[0];
  const rows = live.length ? live : (example?.rows ?? []).map(([key, value]) => ({ key, value }));

  return (
    <aside className={`flex flex-col gap-4 ${className}`}>
      <section
        aria-labelledby="menao-comprend"
        className="flex flex-col gap-3 rounded-[1.375rem] bg-foreground p-5 text-white sm:gap-4 sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="menao-comprend"
            className="font-sans text-xs font-bold tracking-[0.06em] text-[#9fb3ff] uppercase sm:text-[0.8125rem]"
          >
            {t.understanding.title}
          </h2>
          {!live.length && (
            <span className="hidden text-xs text-white/75 lg:inline">
              {t.understanding.preview}
            </span>
          )}
        </div>
        <ul aria-live="polite" className="flex flex-col gap-3">
          {rows.map((row) => (
            <li
              key={`${row.key}-${row.value}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] px-3 py-2.5 text-sm lg:justify-start lg:rounded-[0.875rem]"
            >
              <span
                aria-hidden="true"
                className="hidden size-7 shrink-0 items-center justify-center rounded-full bg-primary lg:flex"
              >
                <Check strokeWidth={3} className="size-3.5" />
              </span>
              <span className="flex min-w-0 flex-1 items-center justify-between gap-3 lg:flex-col lg:items-start lg:gap-0.5">
                <span className="text-white/75 lg:text-xs">{row.key}</span>
                <span className="text-right font-semibold lg:text-left lg:text-[0.9375rem]">
                  {row.value}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[0.8125rem] leading-normal text-white/75">{t.understanding.note}</p>
      </section>

      <section
        aria-labelledby="essayez-exemple"
        className="hidden flex-col gap-2.5 rounded-3xl border border-border bg-surface p-5 lg:flex"
      >
        <h2 id="essayez-exemple" className="font-sans text-sm font-bold tracking-normal">
          {t.examples.title}
        </h2>
        {t.examples.items.map((item, i) => {
          const on = i === index;
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={on}
              onClick={() => {
                bridge?.setExample(i);
                bridge?.fill({ text: item.text });
              }}
              className={`min-h-11 rounded-[0.875rem] border px-3.5 py-3 text-left text-sm font-medium text-foreground transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                on
                  ? "border-primary bg-primary-softer"
                  : "border-border bg-surface hover:border-primary/30 hover:bg-primary-softer"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </section>
    </aside>
  );
}
