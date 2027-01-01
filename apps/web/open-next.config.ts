import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * Hébergement Cloudflare Workers (spec §4.4 règle 13). Pages publiques pré-générées et en cache :
 * cache des pages dans R2 (copie proche du visiteur), relecture en arrière-plan par une file
 * (Durable Object), et `revalidatePath` partagé entre instances (D1).
 */
const config = defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "long-lived" }),
  queue: doQueue,
  tagCache: d1NextTagCache,
  enableCacheInterception: true,
});

/**
 * Qui écrit la session en dernier (F-512, ADR 0671) ? Par défaut, OpenNext pose les cookies du proxy
 * après ceux de la page : une session rafraîchie par le proxy revenait donc par-dessus une
 * déconnexion, un changement de mot de passe ou un lien reçu. Pour les actions et les routes
 * `/auth/`, la réponse de la page l'emporte, comme dans Next.js. Ailleurs, rien ne change.
 */
export default {
  ...config,
  dangerous: {
    ...config.dangerous,
    headersAndCookiesPriority: (event: { method: string; rawPath: string }) =>
      event.method !== "GET" || event.rawPath.startsWith("/auth/") ? "handler" : "middleware",
  },
} satisfies typeof config;
