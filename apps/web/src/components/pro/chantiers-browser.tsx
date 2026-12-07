"use client";

import { ARTISAN_STAGES, artisanStage, chantierPhase, type ArtisanStage } from "@menao/core";
import { STAGE_COLORS } from "@menao/ui-tokens";
import { Search } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { ChantierCards, type ChantierListItem } from "./chantier-list";
import { ListGroupTitle } from "./list-group-title";

const l = fr.pro.worklists;

type Filter = "tous" | ArtisanStage;
const lc = fr.proLive;

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Filtres et recherche de la liste des chantiers (lot 102, F-246, ADR 0444) : une pastille par
 * étape du chantier, dans sa couleur, avec le nombre de chantiers qu'elle affiche, et la recherche
 * par client, ville ou titre. « Tous » montre d'abord les chantiers en cours, puis les terminés à
 * part. Chantiers en cartes avec leur photo.
 */
export function ChantiersBrowser({
  rows,
  photos,
  money,
  base,
  example = false,
}: {
  rows: readonly ChantierListItem[];
  photos?: Readonly<Record<string, string>>;
  money?: Readonly<Record<string, { paidCents: number; totalCents: number }>>;
  base?: string;
  example?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("tous");
  const [query, setQuery] = useState("");
  const needle = normalize(query.trim());
  const matching = needle
    ? rows.filter((r) =>
        normalize(
          [r.title, r.client_first_name, r.client_last_name, r.code_postal, r.ville_nom]
            .filter(Boolean)
            .join(" "),
        ).includes(needle),
      )
    : rows;
  const inFilter = (r: ChantierListItem, f: Filter) => f === "tous" || artisanStage(r.status) === f;
  const count = (f: Filter) => rows.filter((r) => inFilter(r, f)).length;
  const filters = (["tous", ...ARTISAN_STAGES] as const).filter(
    (f) => f === "tous" || count(f) > 0,
  );
  const shown = matching.filter((r) => inFilter(r, filter));
  const active =
    filter === "tous" ? shown.filter((r) => chantierPhase(r.status) !== "termines") : shown;
  const finished =
    filter === "tous" ? shown.filter((r) => chantierPhase(r.status) === "termines") : [];
  const cards = { photos, money, base, example };

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div
          role="group"
          aria-label={lc.chantiers.filtersLabel}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-1 sm:flex-wrap sm:px-0"
        >
          {filters.map((f) => {
            const tone = f === "tous" ? null : STAGE_COLORS[f];
            const pressed = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={pressed}
                onClick={() => setFilter(f)}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-pill border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                  pressed
                    ? tone
                      ? "border-transparent"
                      : "border-foreground bg-foreground text-surface"
                    : "border-border bg-surface text-label hover:bg-background"
                }`}
                style={pressed && tone ? { backgroundColor: tone.bg, color: tone.fg } : undefined}
              >
                {tone && (
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: tone.fg }}
                  />
                )}
                {f === "tous" ? lc.chantiers.all : lc.stages[f]}
                <span className="font-medium tabular-nums opacity-70">{count(f)}</span>
              </button>
            );
          })}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-input border border-border bg-surface px-3.5 text-muted-foreground focus-within:ring-4 focus-within:ring-primary/20 sm:h-10 sm:w-64">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">{l.searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={l.search}
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
          {needle ? l.noMatch : lc.chantiers.noMatch}
        </p>
      ) : (
        <>
          {active.length > 0 && <ChantierCards rows={active} {...cards} />}
          {finished.length > 0 && (
            <section aria-labelledby="chantiers-termines" className="flex flex-col gap-3">
              <ListGroupTitle
                id="chantiers-termines"
                title={l.finishedGroup}
                count={finished.length}
              />
              <ChantierCards rows={finished} {...cards} />
            </section>
          )}
        </>
      )}
    </>
  );
}
