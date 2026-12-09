/**
 * Liens signés gardés en mémoire (F-268, P2-17) : une fiche relue au retour d'un autre écran
 * reprend les mêmes liens tant qu'ils restent valables, au lieu d'en demander de nouveaux. Le lien
 * ne change pas : les photos déjà affichées ne redeviennent pas des cases vides le temps du
 * rechargement. Sans dépendance (testé seul) ; le chargement est dans `signed-urls.ts`.
 */

/** Durée de validité demandée pour un lien signé (secondes). */
export const SIGNED_URL_SECONDS = 3600;
/** Un lien qui expire dans moins de dix minutes est redemandé. */
const REUSE_MARGIN_MS = 10 * 60_000;
/** Liens gardés au plus (les plus anciens sont oubliés). */
const MAX_ENTRIES = 500;

export type SignedUrlCache = {
  get: (bucket: string, path: string, now?: number) => string | null;
  set: (bucket: string, path: string, url: string, now?: number) => void;
};

export function createSignedUrlCache(): SignedUrlCache {
  const entries = new Map<string, { url: string; expiresAt: number }>();
  const key = (bucket: string, path: string) => `${bucket}/${path}`;
  return {
    get(bucket, path, now = Date.now()) {
      const entry = entries.get(key(bucket, path));
      if (!entry) return null;
      if (entry.expiresAt - now < REUSE_MARGIN_MS) {
        entries.delete(key(bucket, path));
        return null;
      }
      return entry.url;
    },
    set(bucket, path, url, now = Date.now()) {
      entries.delete(key(bucket, path));
      entries.set(key(bucket, path), { url, expiresAt: now + SIGNED_URL_SECONDS * 1000 });
      if (entries.size > MAX_ENTRIES) {
        const oldest = entries.keys().next().value;
        if (oldest !== undefined) entries.delete(oldest);
      }
    },
  };
}
