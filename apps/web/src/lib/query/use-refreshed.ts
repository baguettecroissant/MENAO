"use client";

import { QueryClientContext, type QueryKey } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useContext } from "react";

/**
 * Relit l'écran en cache et la page du serveur après un enregistrement. Marche aussi hors de
 * l'espace (pages d'exemples), où il n'y a pas de cache. `later` : on quitte l'écran, il se relira
 * à son prochain affichage.
 */
export function useRefreshed(queryKey: QueryKey): (when?: "now" | "later") => Promise<void> {
  const queryClient = useContext(QueryClientContext);
  const router = useRouter();
  return useCallback(
    async (when = "now") => {
      const refetchType = when === "later" ? "none" : "active";
      await queryClient?.invalidateQueries({ queryKey, refetchType });
      if (when === "now") router.refresh();
    },
    [queryClient, queryKey, router],
  );
}
