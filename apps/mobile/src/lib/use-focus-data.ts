import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { onLiveChange } from "./live-signal";
import {
  inflightScreen,
  onScreenInvalidated,
  readScreenCache,
  sameScreenData,
  takeFreshPreload,
  writeScreenCache,
  type ScreenCacheKey,
} from "./screen-cache";

/** Relances après le retour d'un paiement ou d'une signature, confirmés par webhook. */
const RETRY_DELAYS_MS = [1500, 3000, 5000, 8000];

/**
 * Données d'un écran, rechargées à chaque retour sur l'écran, et fonction pour les recharger après
 * une action. Un écran déjà ouvert pendant la session s'affiche aussitôt avec ses dernières
 * données (screen-cache), mises à jour en arrière-plan ; undefined seulement au tout premier
 * chargement. L'écran n'est redessiné que si les données ont changé.
 * Tant que `waiting` répond vrai (paiement ou signature en cours d'enregistrement), le chargement
 * est relancé quelques fois. `load` et `waiting` doivent être stables (useCallback) ; un écran à
 * paramètre passe `cacheKey` (« chantier:<id> »), sa fonction changeant à chaque ouverture. Un
 * onglet (« tab:… ») est gardé sur le téléphone ; chargé d'avance à l'instant (préchargement,
 * ADR 0192), il s'affiche sans recharger.
 */
export function useFocusData<T>(
  load: () => Promise<T>,
  waiting?: (value: T) => boolean,
  cacheKey?: string,
): readonly [T | undefined, () => Promise<void>] {
  const key: ScreenCacheKey = cacheKey ?? load;
  const [data, setData] = useState<T | undefined>(() => readScreenCache<T>(key));
  const apply = useCallback(
    (value: T) => {
      writeScreenCache(key, value);
      setData((current) => (sameScreenData(current, value) ? current : value));
    },
    [key],
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const run = (attempt: number) => {
        load().then((value) => {
          if (!active) return;
          apply(value);
          const delay = RETRY_DELAYS_MS[attempt];
          if (delay !== undefined && waiting?.(value)) {
            timer = setTimeout(() => run(attempt + 1), delay);
          }
        });
      };
      const pending = inflightScreen(key);
      if (takeFreshPreload(key)) {
        const preloaded = readScreenCache<T>(key);
        if (preloaded !== undefined) apply(preloaded);
      } else if (pending) {
        // Chargement d'avance déjà parti (toucher de la ligne) : on l'attend plutôt que de
        // recommencer ; en cas d'échec, l'écran charge lui-même.
        void pending.then((value) => {
          if (!active) return;
          if (value === null || value === undefined) run(0);
          else apply(value as T);
          takeFreshPreload(key);
        });
      } else {
        run(0);
      }
      // Changement poussé par la base ou retour au premier plan (F-263) : l'écran affiché se
      // relit, sans attendre qu'on tire pour actualiser.
      const stopLive = onLiveChange(() => run(RETRY_DELAYS_MS.length));
      return () => {
        active = false;
        clearTimeout(timer);
        stopLive();
      };
    }, [load, waiting, apply, key]),
  );
  const reload = useCallback(() => load().then(apply), [load, apply]);
  // Action faite ou annulée ailleurs (ADR 0195) : l'écran affiché se recharge.
  useEffect(() => {
    if (typeof key !== "string") return;
    return onScreenInvalidated(key, () => void reload());
  }, [key, reload]);
  return [data, reload] as const;
}

/**
 * Dernières données lues d'un éditeur : une relecture qui échoue (retour au premier plan sans
 * réseau) ne ferme pas l'écran sur une saisie en cours (F-377).
 */
export function useLastLoaded<T>(data: T | null | undefined): T | null | undefined {
  const [last, setLast] = useState<T | null>(null);
  if (data && data !== last) setLast(data);
  return data ?? last ?? data;
}
