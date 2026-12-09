import { createSignedUrlCache, SIGNED_URL_SECONDS } from "./signed-url-cache";
import { supabase } from "./supabase";

const cache = createSignedUrlCache();

/**
 * Liens signés (1 h) des fichiers d'un espace privé, par chemin ; les droits RLS s'appliquent.
 * Les liens encore valables sont repris tels quels (F-268) : une fiche relue garde ses photos.
 */
export async function signedUrlMap(
  bucket: string,
  paths: readonly (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const out = new Map<string, string>();
  const missing: string[] = [];
  for (const path of unique) {
    const url = cache.get(bucket, path);
    if (url) out.set(path, url);
    else missing.push(path);
  }
  if (missing.length > 0) {
    const { data } = await supabase.storage
      .from(bucket)
      .createSignedUrls(missing, SIGNED_URL_SECONDS);
    for (const s of data ?? []) {
      if (s.path && s.signedUrl) {
        cache.set(bucket, s.path, s.signedUrl);
        out.set(s.path, s.signedUrl);
      }
    }
  }
  return out;
}

/** Lien signé d'un seul fichier, ou null. */
export async function signedUrl(bucket: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  return (await signedUrlMap(bucket, [path])).get(path) ?? null;
}
