import type { QueryClient } from "@tanstack/react-query";
import { fetchCommercialViews, type CommercialRef, type LoadedCommercialViews } from "./view-refs";
import type { CommercialViewKind, CommercialViews } from "./views";

/**
 * Cache de l'espace commercial (navigation sans serveur, ADR 0418) : une clé par écran,
 * `["commercial", kind]` ou `["commercial", kind, id]` pour une fiche.
 */
export const COMMERCIAL_KEY = ["commercial"] as const;

export const commercialKey = (kind: CommercialViewKind, id?: string) =>
  id ? ([...COMMERCIAL_KEY, kind, id] as const) : ([...COMMERCIAL_KEY, kind] as const);

/** Nom d'une vue dans une réponse de `fetchCommercialViews`. */
export const commercialRefKey = (ref: CommercialRef) =>
  ref.id ? `${ref.kind}:${ref.id}` : ref.kind;

/**
 * Range dans le cache les vues lues, sauf si une lecture plus récente (page du serveur, écran
 * ouvert entre-temps) a eu lieu depuis la demande.
 */
export function storeCommercialViews(
  queryClient: QueryClient,
  refs: readonly CommercialRef[],
  loaded: LoadedCommercialViews,
  askedAt: number,
) {
  for (const ref of refs) {
    const view = loaded[commercialRefKey(ref)];
    const key = commercialKey(ref.kind, ref.id);
    const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (view !== undefined && updatedAt < askedAt) queryClient.setQueryData(key, view);
  }
}

/** Lecture d'un écran de l'espace commercial, partagée par l'écran et la lecture d'avance. */
export const commercialQuery = <K extends CommercialViewKind>(kind: K, id?: string) => ({
  queryKey: commercialKey(kind, id),
  queryFn: async (): Promise<CommercialViews[K]> => {
    const ref = { kind, id };
    const loaded = await fetchCommercialViews([ref]);
    return loaded[commercialRefKey(ref)] as CommercialViews[K];
  },
});
