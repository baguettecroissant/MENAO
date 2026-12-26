"use client";

import {
  type Catalogue,
  type CatalogueWork,
  DEFAULT_LIBRARY_SETTINGS,
  type LibrarySettings,
  type OwnMenaoPrice,
  type PricedCatalogueWork,
  type WorkIndex,
  indexWorks,
  priceCatalogue,
} from "@menao/core";
import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { catalogueQuery } from "@/lib/artisan/menao-catalogue";
import type { QuoteMenao } from "@/lib/artisan/quote-articles-query";

export type CatalogueRead = {
  catalogues: readonly Catalogue[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
  /** Lit aussi les métiers que l'entreprise ne suit pas ; rien : c'est fait, ou inutile. */
  widen?: (() => void) | null;
  widening?: boolean;
};

export type MenaoShelf = Omit<CatalogueRead, "catalogues"> & {
  /** Catalogues lus, par métier. */
  catalogues: ReadonlyMap<string, Catalogue>;
  /** Ouvrages de ces métiers, prêts à être cherchés. */
  index: WorkIndex<CatalogueWork>;
  /** Les mêmes, chiffrés avec les réglages et les prix d'achat de l'artisan, par code. */
  priced: ReadonlyMap<string, PricedCatalogueWork>;
};

const EMPTY: readonly string[] = [];

/** Bibliothèque MENAO des métiers demandés (F-378), lue une fois par jour et gardée en mémoire. */
function useCatalogues(trades: readonly string[] | null): CatalogueRead {
  return useQueries({
    queries: (trades ?? EMPTY).map((trade) => catalogueQuery(trade)),
    combine: (results) => ({
      catalogues: results.flatMap((r) => (r.data ? [r.data] : [])),
      loading: results.some((r) => r.isPending),
      failed: results.some((r) => r.isError),
      retry: () => results.forEach((r) => void (r.isError && r.refetch())),
    }),
  });
}

/**
 * Les métiers de l'entreprise d'abord. Tous les autres se lisent à la demande, quand une recherche
 * n'y suffit pas : ils arrivent ensemble, la liste ne bouge qu'une fois.
 */
export function useWideCatalogues(
  near: readonly string[] | null,
  every: readonly string[],
): CatalogueRead {
  const [wide, setWide] = useState(false);
  const base = useCatalogues(near);
  const all = useCatalogues(wide ? every : EMPTY);
  const more = near !== null && every.some((code) => !near.includes(code));
  return {
    ...(wide && !all.loading ? all : base),
    widen: more && !wide ? () => setWide(true) : null,
    widening: wide && all.loading,
  };
}

/** Recherche et prix : tout se calcule ici, sans aller-retour, dès qu'un réglage change. */
export function usePricedShelf(
  { catalogues, loading, failed, retry, widen = null, widening = false }: CatalogueRead,
  settings: LibrarySettings,
  own: readonly OwnMenaoPrice[],
): MenaoShelf {
  const index = useMemo(
    () =>
      indexWorks(
        catalogues.flatMap((c) =>
          c.works.map((work): CatalogueWork => ({ ...work, trade: c.trade })),
        ),
      ),
    [catalogues],
  );
  const priced = useMemo(() => {
    const prices = new Map(own);
    return new Map(
      catalogues.flatMap((c) => priceCatalogue(c, settings, prices)).map((w) => [w.code, w]),
    );
  }, [catalogues, settings, own]);
  return useMemo(
    () => ({
      catalogues: new Map(catalogues.map((c) => [c.trade, c])),
      index,
      priced,
      loading,
      failed,
      retry,
      widen,
      widening,
    }),
    [catalogues, index, priced, loading, failed, retry, widen, widening],
  );
}

/** Bibliothèque MENAO à portée d'un devis, d'un avenant ou d'une facture. */
export type QuoteShelf = MenaoShelf & Pick<QuoteMenao, "trades" | "settings">;

const NO_PRICES: readonly OwnMenaoPrice[] = [];

/**
 * Les ouvrages MENAO des métiers de l'entreprise, à ses prix, sans ceux qu'elle a adaptés : pour
 * eux, c'est sa version qui est proposée. Rien tant que la base n'a pas le catalogue complet.
 */
export function useQuoteShelf(
  menao: QuoteMenao | null | undefined,
  /** Métiers lus aussi, même si l'entreprise ne les suit pas : ceux du lot à chiffrer (F-400). */
  also: readonly string[] = EMPTY,
): QuoteShelf | null {
  const read = useWideCatalogues(
    menao
      ? menao.trades.filter((tr) => tr.mine || also.includes(tr.code)).map((tr) => tr.code)
      : null,
    menao ? menao.trades.map((tr) => tr.code) : EMPTY,
  );
  const catalogues = useMemo(() => {
    const adapted = new Set(menao?.adapted);
    return read.catalogues.map((c) => ({
      ...c,
      works: c.works.filter((w) => !adapted.has(w.code)),
    }));
  }, [read.catalogues, menao?.adapted]);
  const shelf = usePricedShelf(
    { ...read, catalogues },
    menao?.settings ?? DEFAULT_LIBRARY_SETTINGS,
    menao?.own ?? NO_PRICES,
  );
  return useMemo(
    () => (menao ? { ...shelf, trades: menao.trades, settings: menao.settings } : null),
    [shelf, menao],
  );
}
