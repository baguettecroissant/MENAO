import { hashKey, type QueryClient } from "@tanstack/react-query";
import { refreshClientViews, type ClientRef, type LoadedClientViews } from "./view-actions";
import type { ClientViewKind, ClientViews } from "./views";

/**
 * Cache de l'espace client (navigation sans serveur, ADR 0417) : une clé par écran,
 * `["client", kind]` ou `["client", kind, id]` pour une fiche.
 */
export const CLIENT_KEY = ["client"] as const;

export const clientKey = (kind: ClientViewKind, id?: string) =>
  id ? ([...CLIENT_KEY, kind, id] as const) : ([...CLIENT_KEY, kind] as const);

/** Nom d'une vue dans une réponse de `refreshClientViews`. */
export const clientRefKey = (ref: ClientRef) => (ref.id ? `${ref.kind}:${ref.id}` : ref.kind);

/**
 * Range dans le cache les vues lues, sauf si une lecture plus récente (page du serveur, écran
 * ouvert entre-temps) a eu lieu depuis la demande.
 */
export function storeClientViews(
  queryClient: QueryClient,
  refs: readonly ClientRef[],
  loaded: LoadedClientViews,
  askedAt: number,
) {
  for (const ref of refs) {
    const view = loaded[clientRefKey(ref)];
    const key = clientKey(ref.kind, ref.id);
    const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (view !== undefined && updatedAt < askedAt) queryClient.setQueryData(key, view);
  }
}

/** Lecture d'un écran de l'espace client, partagée par l'écran et la lecture d'avance. */
export const clientQuery = <K extends ClientViewKind>(kind: K, id?: string) => ({
  queryKey: clientKey(kind, id),
  queryFn: async (): Promise<ClientViews[K]> => {
    const ref = { kind, id };
    const loaded = await refreshClientViews([ref]);
    return loaded[clientRefKey(ref)] as ClientViews[K];
  },
});

/** Clé comparable d'une requête (pour l'exclure d'une invalidation). */
export const sameKey = (a: readonly unknown[], b: readonly unknown[]) => hashKey(a) === hashKey(b);
