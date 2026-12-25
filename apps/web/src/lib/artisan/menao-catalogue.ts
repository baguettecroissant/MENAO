import { type Catalogue, COMMON_TRADE, parseCatalogue } from "@menao/core";
import { queryOptions } from "@tanstack/react-query";
import { PRO_KEY } from "./agenda-queries";
import type { SupplyRow } from "./library";

/** Métier du catalogue : nombre d'ouvrages, et s'il fait partie de ceux que l'entreprise suit. */
export type MenaoTrade = { code: string; label: string; works: number; mine: boolean };

/** Prix d'achat de l'entreprise pour une fourniture MENAO : code, prix, perte. */
export type OwnMenaoPrice = [string, { priceCents: number; wasteBp: number }];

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

/** Métiers suivis par l'entreprise, puis les ouvrages de tous les métiers. */
export const followedTrades = (trades: readonly MenaoTrade[]): string[] => [
  ...trades.filter((t) => t.mine).map((t) => t.code),
  COMMON_TRADE,
];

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
