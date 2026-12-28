"use client";

import {
  ARTISAN_STAGES,
  artisanStage,
  CHANTIER_GROUPS,
  groupChantiers,
  type ArtisanStage,
  type ChantierTask,
} from "@menao/core";
import { CircleCheck, Search, SlidersHorizontal } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { ChantierRows, type ChantierExtras, type ChantierListItem } from "./chantier-rows";
import { Fold, FoldGroup } from "./fold";

const t = fr.proLive.chantiers;
const l = fr.pro.worklists;

type Filter = "tous" | ArtisanStage;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const matches = (r: ChantierListItem, needle: string) =>
  normalize(
    [r.title, r.client_first_name, r.client_last_name, r.code_postal, r.ville_nom]
      .filter(Boolean)
      .join(" "),
  ).includes(needle);

/**
 * Page « Chantiers » (F-18), simplifiée (F-454, ADR 0616) : les chantiers rangés par qui doit agir
 * (groupChantiers, @menao/core) — à vous de jouer, en cours et à venir, on attend le client,
 * terminés (repliés). Filtres par étape et recherche en tête ; sur téléphone, derrière deux boutons.
 * Même vue pour les vrais chantiers et les exemples.
 */
export function ChantiersView({
  rows,
  now,
  can,
  base,
  example = false,
  notice,
  empty,
  ...extras
}: ChantierExtras & {
  rows: readonly ChantierListItem[];
  now: Date;
  /** Gestes permis par la place dans l'équipe ; tous par défaut. */
  can?: (task: ChantierTask) => boolean;
  base?: string;
  example?: boolean;
  /** Bandeau au-dessus de la liste (exemples). */
  notice?: ReactNode;
  /** État vide, à la place de la liste. */
  empty?: ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("tous");
  const [query, setQuery] = useState("");
  // Téléphone : recherche et filtres ouverts d'un toucher.
  const [tool, setTool] = useState<"recherche" | "filtres" | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const needle = normalize(query.trim());
  const inFilter = (r: ChantierListItem, f: Filter) => f === "tous" || artisanStage(r.status) === f;
  const count = (f: Filter) => rows.filter((r) => inFilter(r, f)).length;
  const shown = rows.filter((r) => inFilter(r, filter) && (!needle || matches(r, needle)));
  const groups = groupChantiers(shown, now, can);
  const list = { now, can, base, example, ...extras };

  const toggle = (name: "recherche" | "filtres") => {
    const next = tool === name ? null : name;
    setTool(next);
    if (next === "recherche") requestAnimationFrame(() => search.current?.focus());
  };

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <h1 className="mr-auto text-[1.9375rem] leading-[1.05] sm:text-[2.5rem]">
            {fr.pro.chantiers.title}
          </h1>
          {!empty && (
            <>
              <div className="flex gap-2 sm:hidden">
                <RoundButton
                  label={l.searchLabel}
                  icon={Search}
                  pressed={tool === "recherche" || needle !== ""}
                  onClick={() => toggle("recherche")}
                />
                <RoundButton
                  label={t.filtersLabel}
                  icon={SlidersHorizontal}
                  pressed={tool === "filtres" || filter !== "tous"}
                  onClick={() => toggle("filtres")}
                />
              </div>
              <label
                className={`flex h-12 items-center gap-2.5 rounded-pill border border-border bg-surface px-5 focus-within:ring-4 focus-within:ring-primary/20 max-sm:w-full sm:w-72 lg:w-[20.5rem] ${
                  tool === "recherche" || needle ? "" : "max-sm:hidden"
                }`}
              >
                <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                <span className="sr-only">{l.searchLabel}</span>
                <input
                  ref={search}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={l.search}
                  className="min-w-0 flex-1 bg-transparent text-base text-foreground text-ellipsis outline-none placeholder:text-muted-foreground"
                />
              </label>
            </>
          )}
        </div>
        {notice}
        {empty ?? (
          <>
            <div
              role="group"
              aria-label={t.filtersLabel}
              className={`flex flex-wrap gap-2 ${
                tool === "filtres" || filter !== "tous" ? "" : "max-sm:hidden"
              }`}
            >
              {(["tous", ...ARTISAN_STAGES] as const).map((f) =>
                f === "tous" || count(f) > 0 ? (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={`min-h-10 rounded-pill border px-4 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                      filter === f
                        ? "border-ink bg-ink text-surface"
                        : "border-border bg-surface hover:bg-background"
                    }`}
                  >
                    {f === "tous" ? t.all : fr.proLive.stages[f]}{" "}
                    <span className="tabular-nums">{count(f)}</span>
                  </button>
                ) : null,
              )}
            </div>
            {shown.length === 0 && (
              <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-muted-foreground">
                {needle ? l.noMatch : t.noMatch}
              </p>
            )}
            {CHANTIER_GROUPS.map((group) =>
              groups[group].length === 0 ? null : group === "termines" &&
                filter === "tous" &&
                !needle ? (
                <FoldGroup key={group}>
                  <Fold
                    icon={CircleCheck}
                    title={t.groups.termines}
                    detail={t.count(groups.termines.length)}
                    flush
                  >
                    <ChantierRows rows={groups.termines} {...list} />
                  </Fold>
                </FoldGroup>
              ) : (
                <section
                  key={group}
                  aria-labelledby={`groupe-${group}`}
                  className="flex flex-col gap-3"
                >
                  <h2
                    id={`groupe-${group}`}
                    className="flex items-center gap-2.5 px-0.5 text-[1.25rem] sm:text-[1.375rem]"
                  >
                    {t.groups[group]}
                    <span
                      className={`font-sans text-[0.9375rem] font-semibold tracking-normal tabular-nums ${
                        group === "a_vous"
                          ? "grid h-6 min-w-6 place-items-center rounded-full bg-ink px-1.5 text-sm text-surface"
                          : "text-muted-foreground"
                      }`}
                    >
                      {groups[group].length}
                    </span>
                  </h2>
                  <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
                    <ChantierRows rows={groups[group]} labelledBy={`groupe-${group}`} {...list} />
                  </div>
                </section>
              ),
            )}
          </>
        )}
      </div>
    </main>
  );
}

function RoundButton({
  label,
  icon: Icon,
  pressed,
  onClick,
}: {
  label: string;
  icon: typeof Search;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`grid size-11 place-items-center rounded-full border transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
        pressed ? "border-ink bg-ink text-surface" : "border-border bg-surface"
      }`}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
