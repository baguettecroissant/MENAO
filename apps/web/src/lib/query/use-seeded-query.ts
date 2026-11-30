"use client";

import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { use, useEffect } from "react";

/**
 * Données d'une page en mode appli (ADR 0405, 0406) : le serveur envoie une promesse sans faire
 * attendre la page. Déjà en cache (page revisitée) : affichage immédiat, puis remplacement par
 * les données fraîches du serveur dès qu'elles arrivent. Première visite : on attend la promesse
 * (écran de chargement de la rubrique). Ensuite, `queryFn` relit dans le navigateur (retour sur
 * l'onglet, mise à jour en direct).
 */
export function useSeededQuery<T>({
  queryKey,
  queryFn,
  seed,
  refetchOnWindowFocus,
}: {
  queryKey: QueryKey;
  queryFn: () => Promise<T>;
  seed: Promise<T>;
  /** Faux pour un écran de saisie : pas de relecture au retour sur l'onglet. */
  refetchOnWindowFocus?: boolean;
}) {
  const queryClient = useQueryClient();
  const cached = queryClient.getQueryData<T>(queryKey);
  // Première visite seulement : rien à montrer tant que le serveur n'a pas répondu.
  const initial = cached === undefined ? use(seed) : undefined;
  useEffect(() => {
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
  const query = useQuery({ queryKey, queryFn, initialData: initial, refetchOnWindowFocus });
  return query.data as T;
}
