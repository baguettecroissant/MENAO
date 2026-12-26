import type { LibraryQuoteLine, LibrarySettings } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { LIBRARY_KEY } from "./library-queries";
import type { OwnMenaoPrice } from "./menao-catalogue";

/** Ouvrage de la bibliothèque proposé dans un devis : son prix et ses lignes, coût privé compris. */
export type QuoteWork = {
  id: string;
  designation: string;
  unit: string;
  priceCents: number;
  /** Plusieurs lignes : ouvrage détaillé (fournitures et main d'œuvre à part). */
  lines: LibraryQuoteLine[];
};

/** De quoi chiffrer la bibliothèque MENAO dans un devis (F-378) ; les ouvrages se lisent à part. */
export type QuoteMenao = {
  /** Ses métiers, les ouvrages de tous les métiers, puis les autres métiers. */
  trades: { code: string; label: string; mine: boolean }[];
  settings: LibrarySettings;
  /** Prix d'achat de l'entreprise pour des fournitures MENAO. */
  own: OwnMenaoPrice[];
  /** Ouvrages MENAO qu'elle a adaptés : sa version est proposée à leur place. */
  adapted: string[];
};

export type QuoteArticles = {
  works: QuoteWork[];
  past: { sentOn: string; lines: QuoteLineInput[] }[];
  /** Rien : bibliothèque MENAO complète absente de la base. */
  menao: QuoteMenao | null;
};

export const NO_ARTICLES: QuoteArticles = { works: [], past: [], menao: null };

/** Adresse de lecture (`app/pro/(espace)/(argent)/bibliotheque/articles/route.ts`). */
const QUOTE_ARTICLES_PATH = "/pro/bibliotheque/articles";

/**
 * Lecture par une simple requête, pas par une action serveur : les actions passent l'une après
 * l'autre, et l'enregistrement du devis attendrait derrière la bibliothèque.
 */
async function fetchQuoteArticles(): Promise<QuoteArticles> {
  const response = await fetch(QUOTE_ARTICLES_PATH, { cache: "no-store" });
  if (!response.ok || response.redirected) throw new Error("Lecture impossible");
  return (await response.json()) as QuoteArticles;
}

/** Gardés cinq minutes d'un devis à l'autre ; relus dès que la bibliothèque change. */
export const quoteArticlesQuery = {
  queryKey: [...LIBRARY_KEY, "articles"] as const,
  queryFn: fetchQuoteArticles,
  staleTime: 5 * 60_000,
  refetchOnWindowFocus: false,
};
