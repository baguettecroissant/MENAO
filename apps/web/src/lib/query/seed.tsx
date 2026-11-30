"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect } from "react";

/**
 * Données envoyées par le serveur avec la page (navigation sans serveur, ADR 0413) : rangées dans
 * le cache du navigateur dès leur arrivée. La page ne les affiche pas elle-même : c'est l'écran du
 * navigateur qui lit le cache. Sert au premier chargement et après chaque enregistrement
 * (`revalidatePath` relit la page, donc ses données).
 */
export function Seed<T>({ queryKey, seed }: { queryKey: QueryKey; seed: Promise<T> }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    // Rien encore en cache (premier chargement) : la promesse du serveur sert de lecture en cours,
    // l'écran l'attend au lieu d'en lancer une seconde.
    const state = queryClient.getQueryState(queryKey);
    if (state?.data === undefined && state?.fetchStatus !== "fetching") {
      void queryClient.prefetchQuery({ queryKey, queryFn: () => seed });
      return;
    }
    let live = true;
    seed.then(
      (data) => {
        if (live) queryClient.setQueryData(queryKey, data);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
    // La clé est une valeur : on ne réagit qu'à une nouvelle promesse du serveur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, queryClient]);
  return null;
}
