"use server";

import { getCommercialSpace } from "@/lib/commercial/space";
import { EMPTY_RESULTS, parseSearchResults, type SearchResults } from "./search-data";

/**
 * Recherche de l'espace commercial (F-325, ADR 0511) : une seule case pour les artisans, les
 * inscriptions préparées, les prospects suivis (comptes rendus compris), les contacts chauds et la
 * base des entreprises. La base ne renvoie que ce que le conseiller a le droit de voir.
 */
export async function searchCommercial(query: string): Promise<SearchResults | null> {
  const q = query.slice(0, 100);
  if (q.trim().length < 2) return EMPTY_RESULTS;
  const space = await getCommercialSpace("/commercial/recherche");
  if (!space.active) return EMPTY_RESULTS;
  const { data, error } = await space.supabase.rpc("commercial_search", { p_q: q });
  if (error) return null;
  return parseSearchResults(data);
}
