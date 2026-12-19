/** Résultats de la recherche de l'espace commercial (F-325, ADR 0511), tels que les rend la base. */
export type SearchResults = {
  artisans: {
    id: string;
    nom: string;
    commune: string | null;
    attention: string | null;
    status: string;
  }[];
  prepared: {
    id: string;
    nom: string;
    first_name: string | null;
    created_at: string;
    opened: boolean;
    expired: boolean;
  }[];
  prospects: {
    id: string;
    nom: string;
    commune: string | null;
    status: string | null;
    next_action_at: string | null;
    report: string | null;
  }[];
  hot: { id: string; nom: string; commune: string | null; trade: string | null }[];
  base: {
    id: string;
    nom: string;
    commune: string | null;
    code_postal: string | null;
    taken: boolean;
  }[];
  base_count: number;
};

export const EMPTY_RESULTS: SearchResults = {
  artisans: [],
  prepared: [],
  prospects: [],
  hot: [],
  base: [],
  base_count: 0,
};

export function parseSearchResults(raw: unknown): SearchResults {
  if (!raw || typeof raw !== "object") return EMPTY_RESULTS;
  const r = raw as Partial<SearchResults>;
  return {
    artisans: Array.isArray(r.artisans) ? r.artisans : [],
    prepared: Array.isArray(r.prepared) ? r.prepared : [],
    prospects: Array.isArray(r.prospects) ? r.prospects : [],
    hot: Array.isArray(r.hot) ? r.hot : [],
    base: Array.isArray(r.base) ? r.base : [],
    base_count: typeof r.base_count === "number" ? r.base_count : 0,
  };
}
