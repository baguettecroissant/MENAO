"use client";

import {
  COMMON_TRADE,
  type LibrarySettings,
  type PricedCatalogueWork,
  catalogueFamilies,
  searchWorks,
} from "@menao/core";
import { ChevronRight, Plus, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type MouseEvent, useDeferredValue, useMemo, useState } from "react";
import { TradeTools } from "@/components/objects/trade-tools";
import { Button, Select, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setMenaoSupplyPrice } from "@/lib/artisan/library-actions";
import { type MenaoTrade, type OwnMenaoPrice, followedTrades } from "@/lib/artisan/menao-catalogue";
import { reachServer } from "@/lib/reach-server";
import { MenaoRatesBar, useMenaoRates } from "./menao-rates";
import { WidenSearch } from "./menao-widen";
import { MenaoWorkSheet } from "./menao-work-sheet";
import { money, unitText } from "./quote-ui";
import { type CatalogueRead, usePricedShelf, useWideCatalogues } from "./use-menao-catalogue";

const t = fr.pro.library.catalogue;
const m = fr.pro.library.menao;

/** Réponses montrées pour une recherche : au-delà, un mot de plus vaut mieux qu'une page de plus. */
const MAX_RESULTS = 60;

const hours = (milli: number) => (milli / 1000).toLocaleString("fr-FR");
const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export type CatalogueFilters = { query: string; metier: string | null };

/** Métier affiché : celui de l'adresse, sinon le premier que l'entreprise suit. */
const tradeShown = (trades: readonly MenaoTrade[], metier: string | null): string =>
  metier !== null && (metier === COMMON_TRADE || trades.some((tr) => tr.code === metier))
    ? metier
    : (trades.find((tr) => tr.mine)?.code ?? COMMON_TRADE);

type Props = {
  trades: readonly MenaoTrade[];
  settings: LibrarySettings;
  /** Prix d'achat déjà donnés par l'entreprise. */
  own: readonly OwnMenaoPrice[];
  /** Ouvrages déjà adaptés : code MENAO → identifiant dans sa bibliothèque. */
  mine: ReadonlyMap<string, string>;
  filters: CatalogueFilters;
  onFilters: (next: CatalogueFilters) => void;
  hrefOf: (next: CatalogueFilters) => Route;
  workHref: (id: string) => Route;
  /** Page d'exemple : tout se regarde, rien ne s'enregistre. */
  locked?: boolean;
};

/**
 * Bibliothèque d'ouvrages MENAO (F-378, ADR 0548) : tous les ouvrages de ses métiers, rangés par
 * famille ou trouvés par la recherche, à ses prix. Le catalogue est lu une fois par jour ; prix,
 * familles et recherche se calculent dans le navigateur, sans attente.
 */
export function MenaoCatalogue(props: Props) {
  const { trades, filters } = props;
  const read = useWideCatalogues(
    [...new Set([...followedTrades(trades), tradeShown(trades, filters.metier)])],
    [...trades.map((tr) => tr.code), COMMON_TRADE],
  );
  return <MenaoCatalogueBoard {...props} read={read} />;
}

/** Le même écran avec des catalogues déjà en main (page d'exemple). */
export function MenaoCatalogueBoard({
  trades,
  settings,
  own,
  mine,
  filters,
  onFilters,
  hrefOf,
  workHref,
  locked = false,
  read,
}: Props & { read: CatalogueRead }) {
  const { query } = filters;
  const rates = useMenaoRates(settings);
  const followed = trades.filter((tr) => tr.mine);
  const trade = tradeShown(trades, filters.metier);
  const [family, setFamily] = useState<string | null>(null);
  const [others, setOthers] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  // Prix d'achat changés ici, avant que la bibliothèque ne soit relue.
  const [typed, setTyped] = useState<ReadonlyMap<string, number | null>>(new Map());
  const prices = useMemo<OwnMenaoPrice[]>(() => {
    const all = new Map(own);
    for (const [code, priceCents] of typed) {
      if (priceCents === null) all.delete(code);
      else all.set(code, { priceCents, wasteBp: all.get(code)?.wasteBp ?? 0 });
    }
    return [...all];
  }, [own, typed]);

  const shelf = usePricedShelf(read, rates.settings, prices);
  const catalogue = shelf.catalogues.get(trade) ?? null;

  const words = useDeferredValue(query);
  const searching = words.trim().length > 1;
  const found = useMemo(
    () => (searching ? searchWorks(shelf.index, words, MAX_RESULTS + 1) : []),
    [shelf.index, words, searching],
  );
  const families = useMemo(
    () => catalogueFamilies(catalogue?.works ?? [], t.noFamily),
    [catalogue],
  );
  const essentials = useMemo(
    () => (catalogue?.works ?? []).filter((w) => w.essential),
    [catalogue],
  );
  const shownFamily = families.find((f) => f.name === family) ?? null;
  const everyday = !shownFamily && essentials.length > 0;
  const listed = shownFamily?.works ?? (everyday ? essentials : (families[0]?.works ?? []));
  const title = shownFamily?.name ?? (everyday ? t.essentials : (families[0]?.name ?? ""));
  const works = (searching ? found.slice(0, MAX_RESULTS) : listed).flatMap((w) => {
    const priced = shelf.priced.get(w.code);
    return priced ? [priced] : [];
  });

  const labelOf = (code: string) =>
    code === COMMON_TRADE ? t.common : (trades.find((tr) => tr.code === code)?.label ?? "");
  const total = shelf.index.entries.length;
  const opened = open ? (shelf.priced.get(open) ?? null) : null;
  const mineId = opened ? mine.get(opened.code) : undefined;
  const pricesOn = [...shelf.catalogues.values()]
    .map((c) => c.pricesOn)
    .filter((d): d is string => d !== null)
    .sort()
    .at(-1);

  /** Lien de métier : sur place au clic simple ; nouvel onglet toujours possible. */
  const pickTrade = (code: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    setFamily(null);
    onFilters({ query: "", metier: code });
  };

  async function savePrice(code: string, priceCents: number | null) {
    const before = typed;
    setTyped(new Map(typed).set(code, priceCents));
    const result = await reachServer(setMenaoSupplyPrice(code, priceCents));
    if (result.ok) return null;
    setTyped(before);
    return result.error;
  }

  const cards = [
    ...followed,
    ...trades.filter((tr) => !tr.mine && (others || tr.code === trade)),
    // Absents de l'extrait montré en exemple.
    ...(!locked || shelf.catalogues.has(COMMON_TRADE)
      ? [{ code: COMMON_TRADE, label: t.common, works: 0 }]
      : []),
  ];

  return (
    <section aria-label={fr.pro.library.views.menao} className="flex flex-col gap-5">
      <div className="grid items-start gap-x-6 gap-y-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="flex flex-col gap-1.5"
        >
          <label htmlFor="menao-recherche" className="text-[0.8125rem] font-semibold text-label">
            {t.searchLabel}
          </label>
          <span className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-[1.125rem] -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="menao-recherche"
              type="search"
              value={query}
              onChange={(event) =>
                onFilters({ query: event.target.value.slice(0, 100), metier: filters.metier })
              }
              placeholder={t.search(total)}
              autoComplete="off"
              className={`${inputClasses} min-h-11! bg-surface! pl-11 text-base`}
            />
          </span>
        </form>
        <MenaoRatesBar rates={rates} locked={locked} />
      </div>

      <nav
        aria-label={m.filtersLabel}
        className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {cards.map((tr) => {
          const count = shelf.catalogues.get(tr.code)?.works.length ?? tr.works;
          return (
            <Link
              key={tr.code}
              href={hrefOf({ query: "", metier: tr.code })}
              data-nav="local"
              onClick={pickTrade(tr.code)}
              aria-current={!searching && trade === tr.code ? "page" : undefined}
              className="flex min-h-15 shrink-0 items-center gap-3 rounded-card border border-border bg-surface py-1.5 pr-4 pl-1.5 shadow-card transition-colors hover:border-primary/40 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-[current=page]:border-primary aria-[current=page]:bg-primary-softer aria-[current=page]:ring-1 aria-[current=page]:ring-primary"
            >
              <TradeTools
                trade={tr.code === COMMON_TRADE ? null : tr.code}
                seed={tr.code}
                className="size-12 rounded-[0.625rem]"
              />
              <span className="flex flex-col">
                <span className="text-[0.9375rem] leading-tight font-semibold whitespace-nowrap">
                  {tr.label}
                </span>
                <span className="text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">
                  {count > 0 ? t.works(count) : "\u00a0"}
                </span>
              </span>
            </Link>
          );
        })}
        {!others && trades.some((tr) => !tr.mine) && (
          <button
            type="button"
            onClick={() => setOthers(true)}
            className="flex min-h-15 shrink-0 items-center gap-2 rounded-card border border-dashed border-border-strong px-4 text-[0.9375rem] font-semibold whitespace-nowrap text-label hover:border-primary/50 hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <Plus aria-hidden="true" className="size-4" />
            {t.others}
          </button>
        )}
      </nav>

      {shelf.failed && !catalogue ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-6 text-sm">
          <p>{t.failed}</p>
          <Button type="button" variant="secondary" size="sm" block={false} onClick={shelf.retry}>
            {t.retry}
          </Button>
        </div>
      ) : (
        <div
          className={searching ? "" : "grid items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)]"}
        >
          {!searching && (
            <Families
              families={families.map((f) => ({ name: f.name, count: f.works.length }))}
              essentials={essentials.length}
              value={shownFamily?.name ?? (everyday ? null : (families[0]?.name ?? null))}
              onChange={setFamily}
            />
          )}
          <WorkList
            key={searching ? "recherche" : `${trade}-${title}`}
            title={searching ? t.results(Math.min(found.length, MAX_RESULTS), words) : title}
            hint={searching && found.length > MAX_RESULTS ? t.firstResults(MAX_RESULTS) : null}
            count={searching ? null : works.length}
            works={works}
            mine={mine}
            loading={shelf.loading && works.length === 0}
            placeOf={searching ? (w) => `${labelOf(w.trade)} · ${w.family ?? t.noFamily}` : null}
            empty={
              searching ? (
                <>
                  <b className="font-semibold text-foreground">{t.noResult(words)}</b>
                  <span>{t.noResultHint}</span>
                </>
              ) : null
            }
            onOpen={setOpen}
            widen={searching ? (shelf.widen ?? null) : null}
            widening={searching && shelf.widening === true}
          />
        </div>
      )}

      <details className="group rounded-card border border-border bg-surface shadow-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-card px-4 text-[0.9375rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:px-5 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
          />
          {t.where}
        </summary>
        <div className="flex max-w-[46rem] flex-col gap-2 px-4 pb-5 text-sm leading-relaxed text-label sm:px-11">
          <p>
            <b>{m.wherePose}</b>
            {m.wherePoseText}
          </p>
          <p>
            <b>{m.whereSupplies}</b>
            {m.whereSuppliesText}
          </p>
          <p>{m.whereOwn}</p>
          <p className="text-muted-foreground">
            {m.whereNote}
            {pricesOn && ` ${t.pricesOn(longDate(pricesOn))}`}
          </p>
        </div>
      </details>

      <MenaoWorkSheet
        work={opened}
        catalogue={opened ? (shelf.catalogues.get(opened.trade) ?? null) : null}
        settings={rates.settings}
        own={new Map(prices)}
        mineHref={mineId ? workHref(mineId) : null}
        onPrice={savePrice}
        onClose={() => setOpen(null)}
        locked={locked}
      />
    </section>
  );
}

/** Familles du métier : une colonne sur ordinateur, un menu natif sur téléphone. */
function Families({
  families,
  essentials,
  value,
  onChange,
}: {
  families: { name: string; count: number }[];
  essentials: number;
  /** Famille affichée ; rien : les plus courants. */
  value: string | null;
  onChange: (family: string | null) => void;
}) {
  const options = [
    ...(essentials > 0 ? [{ name: null, label: t.essentials, count: essentials }] : []),
    ...families.map((f) => ({ name: f.name, label: f.name, count: f.count })),
  ];
  return (
    <>
      <label className="flex flex-col gap-1.5 text-[0.8125rem] font-semibold text-label lg:hidden">
        {t.familyLabel}
        <Select
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          className="min-h-12! bg-surface! text-base font-semibold"
        >
          {options.map((o) => (
            <option key={o.label} value={o.name ?? ""}>
              {`${o.label} (${o.count})`}
            </option>
          ))}
        </Select>
      </label>
      <nav
        aria-label={t.familiesLabel}
        className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-card border border-border bg-surface p-2 shadow-card max-lg:hidden"
      >
        <ul className="flex flex-col gap-0.5">
          {options.map((o) => (
            <li key={o.label}>
              <button
                type="button"
                aria-pressed={o.name === value}
                onClick={() => onChange(o.name)}
                className="flex min-h-10 w-full items-center justify-between gap-3 rounded-input px-3 py-1.5 text-left text-sm leading-snug text-label hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:bg-primary-soft aria-pressed:font-semibold aria-pressed:text-primary-strong"
              >
                {o.label}
                <span className="text-[0.8125rem] font-normal text-muted-foreground tabular-nums">
                  {o.count}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

function WorkList({
  title,
  hint,
  count,
  works,
  mine,
  loading,
  placeOf,
  empty,
  onOpen,
  widen,
  widening,
}: {
  title: string;
  hint: string | null;
  count: number | null;
  works: readonly PricedCatalogueWork[];
  mine: ReadonlyMap<string, string>;
  loading: boolean;
  /** Métier et famille sous le nom, dans les réponses d'une recherche. */
  placeOf: ((work: PricedCatalogueWork) => string) | null;
  empty: React.ReactNode;
  onOpen: (code: string) => void;
  /** « Chercher aussi dans les autres métiers », sous les réponses d'une recherche. */
  widen: (() => void) | null;
  widening: boolean;
}) {
  if (loading) {
    return (
      <div
        role="status"
        className="flex min-h-80 flex-col gap-px overflow-hidden rounded-card border border-border bg-surface shadow-card"
      >
        <span className="sr-only">{t.loading}</span>
        {Array.from({ length: 7 }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="flex h-16 items-center justify-between gap-6 border-b border-border px-4 sm:px-5"
          >
            <span
              className="h-4 animate-pulse rounded-md bg-border/70 motion-reduce:animate-none"
              style={{ width: `${62 - (i % 3) * 11}%` }}
            />
            <span className="h-4 w-20 animate-pulse rounded-md bg-border/70 motion-reduce:animate-none" />
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="min-w-0 rounded-card border border-border bg-surface shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4 pb-3 sm:px-5">
        <h2 aria-live="polite" className="font-display text-lg font-bold tracking-tight">
          {title}
        </h2>
        {(count !== null || hint) && (
          <p className="text-sm text-muted-foreground">{hint ?? t.works(count ?? 0)}</p>
        )}
      </div>
      {works.length === 0 ? (
        <p className="flex flex-col gap-1 border-t border-border px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">
          {empty}
        </p>
      ) : (
        <ul className="grid border-t border-border 3xl:grid-cols-2">
          {works.map((work) => (
            <li
              key={work.code}
              className="border-b border-border last:border-b-0 [content-visibility:auto] [contain-intrinsic-size:auto_4rem] 3xl:odd:border-r"
            >
              <button
                type="button"
                onClick={() => onOpen(work.code)}
                className="group grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2.5 text-left hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_4.5rem_8.5rem_auto] sm:px-5"
              >
                <span className="min-w-0">
                  <span className="block text-[0.9375rem] leading-snug font-semibold text-pretty">
                    {work.designation}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.8125rem] text-muted-foreground empty:hidden">
                    {placeOf && <span>{placeOf(work)}</span>}
                    <span className="tabular-nums sm:hidden">
                      {work.hoursMilli > 0 ? t.hours(hours(work.hoursMilli)) : ""}
                    </span>
                    {mine.has(work.code) && (
                      <span className="rounded-pill bg-primary-soft px-2 py-px text-xs font-semibold text-primary-strong">
                        {t.adapted}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-right text-sm text-muted-foreground tabular-nums max-sm:hidden">
                  {work.hoursMilli > 0 ? t.hours(hours(work.hoursMilli)) : ""}
                </span>
                <span className="text-right whitespace-nowrap">
                  {work.pricing.priceCents === null ? (
                    <span className="text-sm text-muted-foreground">—</span>
                  ) : (
                    <span
                      key={work.pricing.priceCents}
                      className="animate-menao-price text-base font-bold tabular-nums"
                    >
                      {money(work.pricing.priceCents)}
                    </span>
                  )}
                  <span className="block text-xs text-muted-foreground">/ {unitText(work)}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 text-border-strong transition-colors group-hover:text-primary max-sm:hidden"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <WidenSearch
        widen={widen}
        widening={widening}
        className="rounded-b-card border-t border-border"
      />
    </div>
  );
}
