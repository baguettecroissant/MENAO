"use client";

import {
  type CatalogueShelf,
  type PostToFind,
  articlePicks,
  catalogueQuoteLine,
  catalogueShelves,
  composedPriceCents,
  formatQuantity,
  indexWorks,
  isQuantityFormula,
  lineTotalHtCents,
  parseQuantity,
  searchWorks,
  shelfWorks,
  worksNearPost,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Check, Plus, Search } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Button, Select, TextLink, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { QuoteWork } from "@/lib/artisan/quote-articles-query";
import type { AnyRoute } from "@/lib/route";
import { WidenSearch } from "./menao-widen";
import type { PrivateCost } from "./quote-line-form";
import { type PastLines, Segmented, knownUnit, money, unitText } from "./quote-ui";
import type { QuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.quote;
const ta = t.articles;
const tc = fr.pro.library.catalogue;
const tf = fr.pro.tenders.finder;

/** Article choisi, prêt à entrer au devis : une ligne, ou celles d'un ouvrage détaillé. */
export type PickedLine = { line: QuoteLineInput; cost: PrivateCost };

type Article = {
  key: string;
  designation: string;
  /** « Votre bibliothèque » ou « Dans 4 de vos devis ». */
  source: string;
  priceCents: number;
  /** Unité de l'ouvrage, et la même telle qu'elle s'écrit. */
  unit: string;
  unitLabel: string;
  lines: PickedLine[];
};

/** Rangées ajoutées à chaque fois que l'on approche du bas de la liste. */
const PAGE = 40;
/** Réponses de la bibliothèque MENAO à une recherche. */
const MAX_FOUND = 80;
/** Ses articles, en tête des ouvrages proches d'un poste ou d'une recherche pour ce poste. */
const MAX_OWN = 5;

const shelfKey = (shelf: CatalogueShelf) => `${shelf.trade}|${shelf.family ?? ""}`;

/** Rayons de chaque métier suivi. */
const shelvesOf = (menao: QuoteShelf) =>
  menao.trades.flatMap(({ code, label, mine }) => {
    const catalogue = mine ? menao.catalogues.get(code) : undefined;
    if (!catalogue || catalogue.works.length === 0) return [];
    const labels = { essentials: tc.essentials, other: tc.noFamily };
    return [{ label, options: catalogueShelves(catalogue, labels) }];
  });

/** Ouvrages MENAO à ses prix, sous la même forme que ses articles ; aucun sans prix. */
function menaoArticles(menao: QuoteShelf, works: readonly { code: string }[]): Article[] {
  return works.flatMap(({ code }): Article[] => {
    const work = menao.priced.get(code);
    const line = work ? catalogueQuoteLine(work) : null;
    if (!work || !line) return [];
    return [
      {
        key: `m-${work.code}`,
        designation: work.designation,
        source: work.family ?? tc.noFamily,
        priceCents: line.unitPriceHtCents,
        unit: work.unit,
        unitLabel: unitText(work),
        lines: [
          {
            line: {
              type: line.type,
              designation: line.designation,
              description: line.description,
              quantityMilli: 1000,
              unit: knownUnit(line.unit) ? line.unit : "u",
              unitPriceHtCents: line.unitPriceHtCents,
              vatRateBp: line.vatRateBp,
            },
            cost: { unitCostCents: line.unitCostCents, workId: null },
          },
        ],
      },
    ];
  });
}

/** Ouvrages et lignes d'anciens devis sous une même forme, les plus utilisés d'abord. */
function articlesOf(works: readonly QuoteWork[], past: PastLines, query: string): Article[] {
  return articlePicks({ works, past, query }).map((pick): Article => {
    if (pick.kind === "past") {
      const { line } = pick;
      return {
        key: `d-${line.designation}|${unitText(line)}`,
        designation: line.designation,
        source: ta.inQuotes(pick.count),
        priceCents: line.unitPriceHtCents,
        unit: line.unit,
        unitLabel: unitText(line),
        lines: [{ line, cost: { unitCostCents: null, workId: null } }],
      };
    }
    const { work } = pick;
    return {
      key: `o-${work.id}`,
      designation: work.designation,
      source: pick.count > 0 ? ta.inQuotes(pick.count) : t.library.heading,
      priceCents: work.priceCents,
      unit: work.unit,
      unitLabel: unitText(work),
      lines: work.lines.map((l) => ({
        line: {
          type: l.type,
          designation: l.designation,
          description: l.description,
          quantityMilli: 1000,
          unit: knownUnit(l.unit) ? l.unit : "u",
          unitPriceHtCents: l.unitPriceHtCents,
          vatRateBp: l.vatRateBp,
        },
        cost: { unitCostCents: l.unitCostCents, workId: l.workId },
      })),
    };
  });
}

/**
 * « Mes articles » (F-377) : une vraie liste où piocher, les articles les plus utilisés en haut,
 * puis le reste de la bibliothèque. On en choisit plusieurs, chacun avec sa quantité, et ils
 * entrent au devis d'un coup.
 */
export function QuoteArticlesPanel({
  open,
  onClose,
  works,
  past,
  menao = null,
  onAdd,
  submitLabel = ta.submit,
  backLabel = ta.back,
}: {
  open: boolean;
  onClose: () => void;
  works: readonly QuoteWork[];
  past: PastLines;
  /** Bibliothèque MENAO (F-378) : un second rayon, à côté de ses articles. */
  menao?: QuoteShelf | null;
  onAdd: (lines: PickedLine[]) => void;
  /** « Ajouter 3 articles au devis », ou à la facture. */
  submitLabel?: (count: number) => string;
  backLabel?: string;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={fr.pro.sheet.quick.articles}
      backLabel={backLabel}
      side
    >
      {open && (
        <ArticlePicker
          works={works}
          past={past}
          menao={menao}
          onPick={(picked) =>
            onAdd(
              picked.flatMap(({ article, quantityMilli }) =>
                article.lines.map((l) => ({ ...l, line: { ...l.line, quantityMilli } })),
              ),
            )
          }
          submitLabel={submitLabel}
        />
      )}
    </Drawer>
  );
}

/**
 * La liste où piocher : ses articles et la bibliothèque MENAO. Avec `near`, elle s'ouvre sur les
 * ouvrages proches d'un poste à chiffrer (F-400), les siens en tête, sans choisir où chercher.
 */
export function ArticlePicker({
  works,
  past,
  menao,
  near = null,
  onPick,
  submitLabel,
}: {
  works: readonly QuoteWork[];
  past: PastLines;
  menao: QuoteShelf | null;
  near?: (PostToFind & { unitLabel: string }) | null;
  /** `totalCents` : prix de tout ce qui est choisi, avec les quantités tapées. */
  onPick: (picked: { article: Article; quantityMilli: number }[], totalCents: number) => void;
  submitLabel: (count: number, totalCents: number) => string;
}) {
  const [query, setQuery] = useState("");
  const asked = useDeferredValue(query);
  /** Articles choisis, dans l'ordre où ils l'ont été, avec la quantité tapée. */
  const [picked, setPicked] = useState<{ article: Article; quantity: string }[]>([]);
  const [shown, setShown] = useState(PAGE);
  const none = works.length === 0 && past.every((q) => q.lines.length === 0);
  const nearMine = useMemo(
    () =>
      near
        ? worksNearPost(
            indexWorks(articlesOf(works, past, "")),
            { designation: near.designation, unit: near.unit },
            MAX_OWN,
            { strict: true },
          )
        : [],
    [near, works, past],
  );
  /** Rayon regardé : ses articles, ou la bibliothèque MENAO quand il n'a encore rien à lui. */
  const [source, setSource] = useState<"mine" | "menao">(near || none ? "menao" : "mine");
  const [picking, setPicking] = useState<CatalogueShelf | null>(null);
  const shelves = useMemo(() => (menao ? shelvesOf(menao) : []), [menao]);
  const shelf = picking ?? shelves[0]?.options[0]?.shelf ?? null;
  const shared = menao !== null && source === "menao" ? menao : null;
  const articles = useMemo(() => {
    if (near) {
      // Les siens et ceux de MENAO arrivent ensemble : la liste ne bouge pas sous le doigt.
      if (shared?.loading) return [];
      if (asked.trim().length < 2) {
        const found = shared ? worksNearPost(shared.index, near, MAX_FOUND) : [];
        return [...nearMine, ...(shared ? menaoArticles(shared, found) : [])];
      }
      return [
        ...articlesOf(works, past, asked).slice(0, shared ? MAX_OWN : undefined),
        ...(shared ? menaoArticles(shared, searchWorks(shared.index, asked, MAX_FOUND)) : []),
      ];
    }
    if (!shared) return articlesOf(works, past, asked);
    if (asked.trim().length > 1) {
      return menaoArticles(shared, searchWorks(shared.index, asked, MAX_FOUND));
    }
    if (!shelf) return [];
    const shelved = shared.catalogues.get(shelf.trade)?.works ?? [];
    return menaoArticles(shared, shelfWorks(shelved, shelf, tc.noFamily));
  }, [near, nearMine, works, past, asked, shared, shelf]);
  const wrong = picked.some((p) => parseQuantity(p.quantity) === null);
  const chosen = picked.map(({ article, quantity }) => ({
    article,
    quantityMilli: parseQuantity(quantity) ?? 1000,
  }));
  const totalCents = composedPriceCents(
    chosen.map(({ article, quantityMilli }) => ({
      quantityMilli,
      unitPriceHtCents: article.priceCents,
    })),
  );

  /** Bas de la liste en vue : la suite arrive toute seule. */
  const more = useCallback((node: HTMLLIElement | null) => {
    if (!node) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE);
      },
      { rootMargin: "400px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  function toggle(article: Article) {
    setPicked((current) =>
      current.some((p) => p.article.key === article.key)
        ? current.filter((p) => p.article.key !== article.key)
        : [...current, { article, quantity: "1" }],
    );
  }

  const setQuantity = (key: string, quantity: string) =>
    setPicked((current) => current.map((p) => (p.article.key === key ? { ...p, quantity } : p)));

  function submit() {
    if (picked.length > 0 && !wrong) onPick(chosen, totalCents);
  }

  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {menao && !near && (
        <Segmented
          label={ta.sources}
          options={[
            { value: "mine", label: fr.pro.sheet.quick.articles },
            { value: "menao", label: fr.pro.library.views.menao },
          ]}
          value={source}
          onChange={(next) => {
            setSource(next);
            setShown(PAGE);
          }}
        />
      )}
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          aria-label={ta.search}
          placeholder={shared ? tc.search(shared.index.entries.length) : ta.search}
          value={query}
          autoFocus={!near}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PAGE);
          }}
          onKeyDown={(event) => {
            // Entrée dans la recherche : prend le premier article, sans envoyer la liste.
            if (event.key !== "Enter") return;
            event.preventDefault();
            const first = articles[0];
            if (query.trim() && first && !picked.some((p) => p.article.key === first.key)) {
              toggle(first);
              setQuery("");
            }
          }}
          className={`${inputClasses} pl-11 text-base`}
        />
      </div>
      {near && articles.length > 0 && asked.trim().length < 2 && (
        <p className="px-0.5 text-sm font-semibold text-label">{tf.near}</p>
      )}
      {shared && shelf && shelves.length > 0 && asked.trim().length < 2 && !near && (
        <Select
          aria-label={tc.familyLabel}
          value={shelfKey(shelf)}
          onChange={(event) => {
            const next = shelves
              .flatMap((s) => s.options)
              .find((o) => shelfKey(o.shelf) === event.target.value);
            if (next) setPicking(next.shelf);
            setShown(PAGE);
          }}
          className="text-base font-semibold"
        >
          {shelves.map((s) => (
            <optgroup key={s.label} label={s.label}>
              {s.options.map((o) => (
                <option key={shelfKey(o.shelf)} value={shelfKey(o.shelf)}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      )}
      {shared && !shared.loading && shared.settings.hourPriceCents === null && (
        <p className="rounded-input bg-primary-softer px-4 py-3 text-sm leading-snug">
          {tc.rates.missing}{" "}
          <TextLink href={"/pro/bibliotheque?vue=menao" as AnyRoute}>{tc.rates.set}</TextLink>
        </p>
      )}
      {articles.length === 0 ? (
        <p className="py-8 text-center text-[0.9375rem] text-muted-foreground">
          {shared
            ? shared.loading
              ? tc.loading
              : shared.settings.hourPriceCents === null
                ? null
                : near && asked.trim().length < 2
                  ? tf.none
                  : tc.noResult(asked)
            : none
              ? ta.empty
              : t.noResult}
        </p>
      ) : (
        <ul className="-mx-2 flex min-h-[40dvh] flex-1 flex-col">
          {articles.slice(0, shown).map((article) => {
            const choice = picked.find((p) => p.article.key === article.key);
            return (
              <li
                key={article.key}
                className={`flex flex-col gap-2 rounded-input px-2 py-1.5 [content-visibility:auto] [contain-intrinsic-size:auto_3.75rem] ${choice ? "bg-primary-softer" : ""}`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={choice !== undefined}
                  aria-label={(choice ? ta.remove : ta.add)(article.designation)}
                  onClick={() => toggle(article)}
                  className="group flex min-h-12 w-full items-center gap-3 rounded-input text-left focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[0.9375rem] leading-snug font-semibold">
                      {article.designation}
                    </span>
                    <span className="text-[0.8125rem] text-muted-foreground">
                      <span className="font-semibold text-label tabular-nums">
                        {money(article.priceCents)}
                      </span>
                      {` ${t.ht} / ${article.unitLabel} · ${article.source}`}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                      choice
                        ? "bg-primary text-surface"
                        : "bg-primary-soft text-primary-strong group-hover:bg-primary group-hover:text-surface"
                    }`}
                  >
                    {choice ? (
                      <Check className="size-4" strokeWidth={2.8} />
                    ) : (
                      <Plus className="size-4" strokeWidth={2.4} />
                    )}
                  </span>
                </button>
                {choice && (
                  <PickedQuantity
                    article={article}
                    value={choice.quantity}
                    onChange={(quantity) => setQuantity(article.key, quantity)}
                  />
                )}
              </li>
            );
          })}
          {articles.length > shown && <li ref={more} aria-hidden="true" className="h-px" />}
        </ul>
      )}
      {shared && (asked.trim().length > 1 || near) && (
        <WidenSearch
          widen={shared.widen ?? null}
          widening={shared.widening === true}
          className="rounded-input"
        />
      )}
      <DrawerFooter>
        {near && picked.length > 0 && (
          <p className="mb-2.5 text-center text-sm text-label">{tf.perUnit(near.unitLabel)}</p>
        )}
        <Button type="submit" size="lg" disabled={picked.length === 0 || wrong}>
          {submitLabel(picked.length, totalCents)}
        </Button>
      </DrawerFooter>
    </form>
  );
}

/** Quantité d'un article choisi ; un calcul (« 4,2 x 2,5 ») devient son résultat. */
function PickedQuantity({
  article,
  value,
  onChange,
}: {
  article: Article;
  value: string;
  onChange: (value: string) => void;
}) {
  const milli = parseQuantity(value);
  return (
    <span className="flex items-center gap-2 pb-1">
      <input
        aria-label={ta.quantity(article.designation)}
        aria-invalid={milli === null || undefined}
        value={value}
        autoFocus
        inputMode="decimal"
        autoComplete="off"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          if (milli !== null && isQuantityFormula(value)) onChange(formatQuantity(milli));
        }}
        className={`${inputClasses} min-h-10! w-28! bg-surface! text-right text-base font-semibold tabular-nums`}
      />
      <span className="text-sm text-label">{article.unitLabel}</span>
      <span className="ml-auto pr-1 text-sm font-semibold tabular-nums">
        {milli === null ? "" : money(lineTotalHtCents(milli, article.priceCents))}
      </span>
    </span>
  );
}
