"use client";

import {
  type Catalogue,
  type CatalogueWork,
  DEFAULT_LIBRARY_SETTINGS,
  type LibrarySettings,
  type PricedCatalogueWork,
  type WorkIndex,
  indexWorks,
  priceCatalogue,
} from "@menao/core";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { type OwnMenaoPrice, catalogueQuery } from "@/lib/artisan/menao-catalogue";
import type { QuoteMenao } from "@/lib/artisan/quote-articles-query";

export type CatalogueRead = {
  catalogues: readonly Catalogue[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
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
export function useCatalogues(trades: readonly string[] | null): CatalogueRead {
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

/** Recherche et prix : tout se calcule ici, sans aller-retour, dès qu'un réglage change. */
export function usePricedShelf(
  { catalogues, loading, failed, retry }: CatalogueRead,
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
    }),
    [catalogues, index, priced, loading, failed, retry],
  );
}

/** Bibliothèque MENAO à portée d'un devis, d'un avenant ou d'une facture. */
export type QuoteShelf = MenaoShelf & Pick<QuoteMenao, "trades" | "settings">;

const NO_PRICES: readonly OwnMenaoPrice[] = [];

/**
 * Les ouvrages MENAO des métiers de l'entreprise, à ses prix, sans ceux qu'elle a adaptés : pour
 * eux, c'est sa version qui est proposée. Rien tant que la base n'a pas le catalogue complet.
 */
export function useQuoteShelf(menao: QuoteMenao | null | undefined): QuoteShelf | null {
  const { catalogues, loading, failed, retry } = useCatalogues(
    menao ? menao.trades.map((tr) => tr.code) : null,
  );
  const read = useMemo((): CatalogueRead => {
    const adapted = new Set(menao?.adapted);
    return {
      catalogues: catalogues.map((c) => ({
        ...c,
        works: c.works.filter((w) => !adapted.has(w.code)),
      })),
      loading,
      failed,
      retry,
    };
  }, [catalogues, loading, failed, retry, menao?.adapted]);
  const shelf = usePricedShelf(
    read,
    menao?.settings ?? DEFAULT_LIBRARY_SETTINGS,
    menao?.own ?? NO_PRICES,
  );
  return useMemo(
    () => (menao ? { ...shelf, trades: menao.trades, settings: menao.settings } : null),
    [shelf, menao],
  );
}
