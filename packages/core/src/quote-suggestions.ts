/**
 * « Oublis possibles » (lot 111, F-284) : lignes que l'artisan met d'habitude dans ce genre de
 * devis et qui manquent au brouillon. On compare le brouillon à ses devis envoyés qui lui
 * ressemblent (au moins deux lignes en commun) ; une ligne est proposée si elle revient dans la
 * moitié au moins de ces devis. Jamais de prix inventé : la ligne reprend le dernier devis.
 */
import { normalizeDesignation } from "./quote-draft";

export type PastQuoteLine = {
  designation: string;
  [key: string]: unknown;
};

export type PastQuote = {
  /** Date d'envoi AAAA-MM-JJ (la plus récente l'emporte pour le libellé et le prix). */
  sentOn: string;
  lines: readonly PastQuoteLine[];
};

export type ForgottenLine<L extends PastQuoteLine> = {
  /** La ligne telle qu'écrite dans le devis le plus récent qui la contient. */
  line: L;
  /** Nombre de devis semblables qui la contiennent. */
  count: number;
  /** Nombre de devis semblables. */
  of: number;
};

/** Minimum de lignes en commun pour qu'un ancien devis soit jugé semblable. */
export const FORGOTTEN_MIN_COMMON = 2;
/** Minimum de devis semblables pour proposer quoi que ce soit. */
export const FORGOTTEN_MIN_SIMILAR = 2;
export const FORGOTTEN_MAX = 3;

export function forgottenLines<L extends PastQuoteLine>(
  current: readonly { designation: string }[],
  past: readonly (PastQuote & { lines: readonly L[] })[],
): ForgottenLine<L>[] {
  const mine = new Set(current.map((l) => normalizeDesignation(l.designation)).filter(Boolean));
  if (mine.size < FORGOTTEN_MIN_COMMON) return [];
  const similar = past.filter((q) => {
    const keys = new Set(q.lines.map((l) => normalizeDesignation(l.designation)));
    let common = 0;
    for (const k of keys) if (mine.has(k)) common += 1;
    return common >= FORGOTTEN_MIN_COMMON;
  });
  if (similar.length < FORGOTTEN_MIN_SIMILAR) return [];
  const found = new Map<string, { line: L; count: number; sentOn: string }>();
  for (const q of similar) {
    const seen = new Set<string>();
    for (const line of q.lines) {
      const key = normalizeDesignation(line.designation);
      if (!key || mine.has(key) || seen.has(key)) continue;
      seen.add(key);
      const prev = found.get(key);
      if (!prev) found.set(key, { line, count: 1, sentOn: q.sentOn });
      else {
        prev.count += 1;
        if (q.sentOn > prev.sentOn) Object.assign(prev, { line, sentOn: q.sentOn });
      }
    }
  }
  return [...found.values()]
    .filter((f) => f.count * 2 >= similar.length)
    .sort((a, b) => b.count - a.count || (a.sentOn < b.sentOn ? 1 : -1))
    .slice(0, FORGOTTEN_MAX)
    .map((f) => ({ line: f.line, count: f.count, of: similar.length }));
}
