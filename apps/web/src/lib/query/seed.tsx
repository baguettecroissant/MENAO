"use client";

import { hashKey, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect } from "react";
import { restoredDate } from "./saved";

/** Lecture du serveur en échec : temps laissé à l'écran pour reprendre la requête à son compte. */
const SECOND_READ_MS = 500;

/**
 * Premier chargement du document : l'écran du navigateur attend que la page du serveur ait rangé
 * ses données (`Seed`) avant de démarrer, sinon il lancerait sa propre lecture en parallèle de
 * celle du serveur (fiche lue deux fois). `ScreenSwitch` lit ce signal ; il passe aussi à vrai à
 * la fin du chargement du document, pour les pages sans données.
 */
let seedReady = false;
const seedListeners = new Set<() => void>();

export function markSeedReady() {
  if (seedReady) return;
  seedReady = true;
  for (const listener of seedListeners) listener();
}

export const seedReadyStore = {
  subscribe(listener: () => void) {
    seedListeners.add(listener);
    if (!seedReady && typeof document !== "undefined") {
      // Page sans données du serveur : le document chargé, rien de plus à attendre.
      const settle = () => window.setTimeout(markSeedReady, 50);
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", settle, { once: true });
      } else settle();
    }
    return () => seedListeners.delete(listener);
  },
  get: () => seedReady,
};

/**
 * Données envoyées par le serveur avec la page (navigation sans serveur, ADR 0413) : rangées dans
 * le cache du navigateur dès leur arrivée. La page ne les affiche pas elle-même : c'est l'écran du
 * navigateur qui lit le cache. Sert au premier chargement et après chaque enregistrement
 * (`revalidatePath` relit la page, donc ses données).
 *
 * `family` (espace client, ADR 0417) : quand de nouvelles données arrivent après un enregistrement,
 * les autres écrans de la famille sont marqués à relire ; ils le seront à leur prochaine ouverture.
 */
export function Seed<T>({
  queryKey,
  seed,
  family,
}: {
  queryKey: QueryKey;
  seed: Promise<T>;
  family?: QueryKey;
}) {
  const queryClient = useQueryClient();
  useEffect(() => {
    // Rien encore en cache (premier chargement) : la promesse du serveur sert de lecture en cours,
    // l'écran l'attend au lieu d'en lancer une seconde.
    const own = hashKey(queryKey);
    const markFamily = () => {
      if (!family) return;
      void queryClient.invalidateQueries({
        queryKey: family,
        refetchType: "none",
        predicate: (query) => query.queryHash !== own,
      });
    };
    const state = queryClient.getQueryState(queryKey);
    // Données de la dernière visite déjà en place (F-506) : affichées tout de suite, et la promesse du
    // serveur est leur relecture, là encore sans en lancer une seconde.
    const empty = state?.data === undefined || restoredDate(queryClient, queryKey) !== null;
    if (empty && state?.fetchStatus !== "fetching") {
      void queryClient.prefetchQuery({ queryKey, queryFn: () => seed }).then(() => {
        // Lecture du serveur en échec (F-406) : l'écran fait la sienne au lieu d'attendre pour rien.
        // Un instant plus tard : il a repris la main sur la requête.
        if (queryClient.getQueryState(queryKey)?.status !== "error") return;
        window.setTimeout(
          () => void queryClient.refetchQueries({ queryKey, exact: true }),
          SECOND_READ_MS,
        );
      });
      markSeedReady();
      // Page jamais ouverte, atteinte par le serveur après un enregistrement (redirection d'une
      // action) : les autres écrans sont aussi à relire. Au premier chargement, le cache est vide.
      markFamily();
      return;
    }
    markSeedReady();
    let live = true;
    seed.then(
      (data) => {
        if (!live) return;
        queryClient.setQueryData(queryKey, data);
        markFamily();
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
