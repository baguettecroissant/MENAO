import { type Catalogue, type OwnMenaoPrice, parseCatalogue } from "@menao/core";
import { queryOptions } from "@tanstack/react-query";
import { PRO_KEY } from "./agenda-queries";
import type { SupplyRow } from "./library";

const DAY = 24 * 60 * 60_000;

async function fetchCatalogue(trade: string): Promise<Catalogue> {
  const response = await fetch(`/pro/bibliotheque/catalogue/${encodeURIComponent(trade)}`);
  if (!response.ok || response.redirected) throw new Error("Lecture impossible");
  return parseCatalogue(await response.json(), trade);
}

/**
 * Ouvrages MENAO d'un métier (F-378), lus à part de la bibliothèque de l'entreprise : le même
 * contenu pour tous, sans prix, gardé une journée. Les prix se calculent à l'écran.
 */
export const catalogueQuery = (trade: string) =>
  queryOptions({
    queryKey: [...PRO_KEY, "catalogue-menao", trade] as const,
    queryFn: () => fetchCatalogue(trade),
    staleTime: DAY,
    gcTime: DAY,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/**
 * Prix d'achat déjà donnés par l'entreprise pour des fournitures MENAO : ils passent avant le
 * relevé public, dans tout le catalogue.
 */
export const ownMenaoPrices = (supplies: readonly SupplyRow[]): OwnMenaoPrice[] =>
  supplies.flatMap((s): OwnMenaoPrice[] =>
    s.menao_code && s.purchase_price_cents !== null
      ? [[s.menao_code, { priceCents: s.purchase_price_cents, wasteBp: s.waste_bp }]]
      : [],
  );
