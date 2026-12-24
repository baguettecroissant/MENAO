"use client";

import { useState } from "react";
import { fr } from "@/i18n/fr";

const VISIBLE = 5;
// Ordre des maquettes : Électricité, Plomberie, Maçonnerie, Peinture, Terrassement, puis le reste.
const FEATURED = ["electricien", "plombier", "macon", "peintre", "terrassier"];
// Page de saisie (F-271, ADR 0467) : huit métiers, puis « Tous les métiers ».
const SEARCH_FEATURED = [...FEATURED, "climaticien", "menuisier", "carreleur"];

/**
 * Raccourcis métiers (maquettes) : sélection unique, qui pré-remplit le métier recherché.
 * - « default » : 5 visibles puis « … » pour afficher la suite.
 * - « cover » : les mêmes, à gauche et plus hautes, posées sur l'image de la baie (F-353).
 * - « search » : page de saisie, sans emoji, 8 visibles puis « Tous les métiers » ; sur téléphone,
 *   une ligne qui défile de côté tant que la liste est repliée.
 */
export function TradeChips({
  trades,
  selected,
  onToggle,
  look = "default",
}: {
  trades: { code: string; label: string }[];
  selected: string | null;
  onToggle: (code: string) => void;
  look?: "default" | "cover" | "search";
}) {
  const search = look === "search";
  const featured = search ? SEARCH_FEATURED : FEATURED;
  const count = search ? SEARCH_FEATURED.length : VISIBLE;
  const [expanded, setExpanded] = useState(false);
  const ordered = [
    ...featured.map((code) => trades.find((t) => t.code === code)).filter((t) => t !== undefined),
    ...trades.filter((t) => !featured.includes(t.code)),
  ];
  // Le métier choisi reste visible même replié.
  const visible = ordered.slice(0, count);
  const chosen = ordered.find((t) => t.code === selected);
  if (!expanded && chosen && !visible.includes(chosen)) visible.push(chosen);
  const list = expanded ? ordered : visible;

  if (search) {
    return (
      <div
        role="group"
        aria-label={fr.search.tradesLegend}
        className={`flex gap-2 ${
          expanded
            ? "flex-wrap"
            : "-mr-4 overflow-x-auto pr-4 [scrollbar-width:none] sm:mr-0 sm:flex-wrap sm:overflow-visible sm:pr-0"
        }`}
      >
        {list.map((trade) => {
          const on = selected === trade.code;
          return (
            <button
              key={trade.code}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(trade.code)}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:min-h-[2.375rem] ${
                on
                  ? "border-primary bg-primary-soft text-primary-strong"
                  : "border-border bg-surface text-label hover:border-primary hover:text-primary-strong"
              }`}
            >
              {fr.tradeDomains[trade.code]?.label ?? trade.label}
            </button>
          );
        })}
        {ordered.length > count && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-dashed border-border-strong px-3.5 text-sm font-semibold text-primary-strong transition-colors hover:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:min-h-[2.375rem]"
          >
            {expanded ? fr.search.page.fewerTrades : fr.search.page.allTrades}
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={fr.search.tradesLegend}
      className={`flex w-full flex-wrap gap-2 ${look === "cover" ? "" : "justify-center"}`}
    >
      {list.map((trade) => {
        const on = selected === trade.code;
        return (
          <button
            key={trade.code}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(trade.code)}
            className={`inline-flex min-h-10 items-center rounded-pill border px-3.5 text-sm font-medium transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
              on
                ? "border-primary bg-primary-soft text-primary-strong"
                : "border-border bg-surface text-foreground hover:border-border-strong"
            }`}
          >
            {fr.tradeDomains[trade.code]?.label ?? trade.label}
          </button>
        );
      })}
      {ordered.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? fr.search.lessTrades : fr.search.moreTrades}
          className="inline-flex min-h-10 items-center rounded-pill border border-border bg-surface px-3.5 text-sm text-muted-foreground hover:border-border-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {expanded ? "−" : "…"}
        </button>
      )}
    </div>
  );
}
