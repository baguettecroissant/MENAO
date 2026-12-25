"use client";

import {
  type Catalogue,
  type CatalogueWork,
  type LibrarySettings,
  type PricedCatalogueWork,
  type WorkIndex,
  indexWorks,
  priceCatalogue,
} from "@menao/core";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { type OwnMenaoPrice, catalogueQuery } from "@/lib/artisan/menao-catalogue";

export type MenaoShelf = {
  /** Catalogues lus, par métier. */
  catalogues: ReadonlyMap<string, Catalogue>;
  /** Ouvrages de ces métiers, prêts à être cherchés. */
  index: WorkIndex<CatalogueWork>;
  /** Les mêmes, chiffrés avec les réglages et les prix d'achat de l'artisan, par code. */
  priced: ReadonlyMap<string, PricedCatalogueWork>;
  loading: boolean;
  failed: boolean;
  retry: () => void;
};

const EMPTY: readonly string[] = [];

/**
 * Bibliothèque MENAO des métiers demandés (F-378), lue une fois par jour et gardée par le
 * navigateur. Les prix se recalculent ici, sans aller-retour, dès qu'un réglage change.
 */
export function useMenaoCatalogue(
  trades: readonly string[] | null,
  settings: LibrarySettings,
  own: readonly OwnMenaoPrice[],
): MenaoShelf {
  const read = useQueries({
    queries: (trades ?? EMPTY).map((trade) => catalogueQuery(trade)),
    combine: (results) => ({
      catalogues: results.flatMap((r) => (r.data ? [r.data] : [])),
      loading: results.some((r) => r.isPending),
      failed: results.some((r) => r.isError),
      retry: () => results.forEach((r) => void (r.isError && r.refetch())),
    }),
  });
  const { catalogues } = read;
  const index = useMemo(
    () =>
      indexWorks(
        catalogues.flatMap((c) =>
          c.works.map(({ parts: _parts, ...work }): CatalogueWork => ({ ...work, trade: c.trade })),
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
      loading: read.loading,
      failed: read.failed,
      retry: read.retry,
    }),
    [catalogues, index, priced, read.loading, read.failed, read.retry],
  );
}
