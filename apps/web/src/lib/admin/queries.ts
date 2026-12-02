import type { QueryClient } from "@tanstack/react-query";
import { adminRefKey, fetchAdminViews, type AdminRef, type LoadedAdminViews } from "./view-refs";
import type { AdminViews } from "./views";
import type { AdminViewKind } from "./views/specs";

/**
 * Cache de l'administration (navigation sans serveur, ADR 0419) : une clé par écran, ses
 * paramètres d'adresse compris, `["admin", kind, id, search]`.
 */
export const ADMIN_KEY = ["admin"] as const;

export const adminKey = (kind: AdminViewKind, id?: string, search?: string) =>
  [...ADMIN_KEY, kind, id ?? "", search ?? ""] as const;

/**
 * Range dans le cache les vues lues, sauf si une lecture plus récente (page du serveur, écran
 * ouvert entre-temps) a eu lieu depuis la demande.
 */
export function storeAdminViews(
  queryClient: QueryClient,
  refs: readonly AdminRef[],
  loaded: LoadedAdminViews,
  askedAt: number,
) {
  for (const ref of refs) {
    const view = loaded[adminRefKey(ref)];
    const key = adminKey(ref.kind, ref.id, ref.search);
    const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (view !== undefined && updatedAt < askedAt) queryClient.setQueryData(key, view);
  }
}

/** Lecture d'un écran de l'administration, partagée par l'écran et la lecture d'avance. */
export const adminQuery = <K extends AdminViewKind>(kind: K, id?: string, search?: string) => ({
  queryKey: adminKey(kind, id, search),
  queryFn: async (): Promise<AdminViews[K]> => {
    const ref: AdminRef = { kind, id, search };
    const loaded = await fetchAdminViews([ref]);
    return loaded[adminRefKey(ref)] as AdminViews[K];
  },
});
