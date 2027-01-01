import type { QueryClient } from "@tanstack/react-query";
import { PRO_KEY } from "./agenda-queries";
import type { FicheKind, FicheViews } from "./fiche-views";
import { fetchProViews, type LoadedFiches } from "./view-refs";

export type { FicheKind } from "./fiche-views";

/** Clé d'une fiche dans le cache : `["pro", "chantier", id]`, `["pro", "demande", id]`… */
export const ficheKey = (kind: FicheKind, id: string) => [...PRO_KEY, kind, id] as const;

/**
 * Range dans le cache les fiches lues, sauf si une lecture plus récente (page du serveur, écran
 * ouvert entre-temps) a eu lieu depuis la demande.
 */
export function storeFiches(queryClient: QueryClient, loaded: LoadedFiches, askedAt: number) {
  for (const [ref, view] of Object.entries(loaded)) {
    const [kind, id] = ref.split(":") as [FicheKind, string];
    const key = ficheKey(kind, id);
    const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (view !== undefined && updatedAt < askedAt) queryClient.setQueryData(key, view);
  }
}

/**
 * Lecture d'une fiche (ADR 0415), partagée par son écran et le préchargement. Les fiches lues en
 * plus (chantier d'une demande acceptée) sont rangées dans le cache au passage.
 */
export const ficheQuery = <K extends FicheKind>(queryClient: QueryClient, kind: K, id: string) => ({
  queryKey: ficheKey(kind, id),
  queryFn: async (): Promise<FicheViews[K]> => {
    const askedAt = Date.now();
    const { fiches: loaded } = await fetchProViews({ fiches: [{ kind, id }] });
    const own = `${kind}:${id}`;
    const { [own]: view, ...others } = loaded;
    storeFiches(queryClient, others, askedAt);
    return (view ?? { kind: "absent" }) as FicheViews[K];
  },
});
