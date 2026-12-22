import {
  COMPANY_SEARCH_ATTEMPTS,
  COMPANY_SEARCH_DOWN_MS,
  COMPANY_SEARCH_MIN_LENGTH,
  companySearchRetryable,
  companySearchUrl,
  parseCompanySearch,
  type CompanySuggestion,
} from "./company-search";

type AnnuaireResponse = { ok: boolean; status: number; json: () => Promise<unknown> };

export type CompanySearchSources = {
  /** Annuaire des entreprises de l'État (ADR 0110), appelé directement par l'écran. */
  annuaire: (url: string, signal: AbortSignal) => Promise<AnnuaireResponse>;
  /** Secours auprès de l'INSEE (ADR 0523) : réponse au même format, `null` s'il ne répond pas. */
  backup: (query: string, signal: AbortSignal) => Promise<unknown>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

export type CompanySearch = (
  query: string,
  signal?: AbortSignal,
  /** Prévient l'écran que la recherche dure, et qu'elle continue. */
  onRetry?: () => void,
) => Promise<CompanySuggestion[]>;

const CACHE_SIZE = 50;
const unavailable = (detail = "") => new Error(`Recherche d'entreprises indisponible${detail}`);
const abandoned = () => new Error("Recherche abandonnée");

/**
 * Recherche d'entreprise du site et de l'application : l'annuaire de l'État d'abord ; s'il est en
 * panne ou trop lent, l'INSEE ; à défaut, deux nouveaux essais plus patients. Après le dernier, une
 * exception : l'écran propose « Réessayer » ou la saisie du SIRET. Une recherche déjà faite pendant
 * la visite n'est pas refaite. Sans AbortSignal.any ni AbortSignal.timeout, absents des iPhone
 * sous iOS 17.4.
 */
export function createCompanySearch({
  annuaire,
  backup,
  now = Date.now,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: CompanySearchSources): CompanySearch {
  const cache = new Map<string, CompanySuggestion[]>();
  let downUntil = 0;

  return async function search(query, signal, onRetry) {
    const q = query.trim();
    if (q.length < COMPANY_SEARCH_MIN_LENGTH) return [];
    const key = q.toLowerCase();
    const known = cache.get(key);
    if (known) return known;

    const remember = (results: CompanySuggestion[]) => {
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string);
      cache.set(key, results);
      return results;
    };
    const askBackup = async (): Promise<CompanySuggestion[] | null> => {
      onRetry?.();
      const answer = await backup(q, signal ?? new AbortController().signal).catch(() => null);
      if (signal?.aborted) throw abandoned();
      return answer === null || answer === undefined ? null : remember(parseCompanySearch(answer));
    };

    let backupAsked = false;
    if (now() < downUntil) {
      backupAsked = true;
      const results = await askBackup();
      if (results) return results;
    }

    let lastError: unknown = null;
    for (const [index, attempt] of COMPANY_SEARCH_ATTEMPTS.entries()) {
      if (index > 0) onRetry?.();
      if (attempt.waitMs > 0) await wait(attempt.waitMs);
      if (signal?.aborted) throw abandoned();

      // Essai annulé par l'écran (nouvelle saisie) ou au bout du délai.
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, attempt.timeoutMs);
      const stop = () => controller.abort();
      signal?.addEventListener("abort", stop);
      try {
        const res = await annuaire(companySearchUrl(q), controller.signal);
        if (res.ok) {
          const results = parseCompanySearch(await res.json());
          downUntil = 0;
          return remember(results);
        }
        lastError = unavailable(` (${res.status})`);
        if (!companySearchRetryable(res.status)) throw lastError;
      } catch (error) {
        if (signal?.aborted) throw abandoned();
        // Coupure du réseau, ou réponse illisible de la passerelle : fetch lève une TypeError,
        // la lecture du JSON une SyntaxError.
        const retryable = timedOut || error instanceof TypeError || error instanceof SyntaxError;
        if (!retryable) throw error;
        lastError = error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
      }

      if (signal?.aborted) throw abandoned();
      downUntil = now() + COMPANY_SEARCH_DOWN_MS;
      if (!backupAsked) {
        backupAsked = true;
        const results = await askBackup();
        if (results) return results;
      }
    }
    throw lastError instanceof Error ? lastError : unavailable();
  };
}
