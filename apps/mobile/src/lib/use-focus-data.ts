import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { onLiveChange } from "./live-signal";
import { networkFailedSince } from "./network";
import {
  inflightScreen,
  onScreenInvalidated,
  onScreensReset,
  readScreenCache,
  sameScreenData,
  screenGeneration,
  takeFreshPreload,
  writeScreenCache,
  type ScreenCacheKey,
} from "./screen-cache";

/** Relances : retour d'un paiement ou d'une signature (confirmés par webhook), réseau coupé. */
const RETRY_DELAYS_MS = [1500, 3000, 5000, 8000];
/** Rien encore à l'écran et pas de réseau : ces essais-là passent avant d'annoncer l'échec. */
const QUIET_RETRIES = 2;

/**
 * Données d'un écran, rechargées à chaque retour sur l'écran, et fonction pour les recharger après
 * une action. Un écran déjà ouvert pendant la session s'affiche aussitôt avec ses dernières
 * données (screen-cache), mises à jour en arrière-plan ; undefined seulement au tout premier
 * chargement. L'écran n'est redessiné que si les données ont changé.
 * Tant que `waiting` répond vrai (paiement ou signature en cours d'enregistrement), le chargement
 * est relancé quelques fois. Réseau coupé, l'écran garde ce qu'il montrait, saisie comprise, et
 * réessaie tout seul (F-377). `load` et `waiting` doivent être stables (useCallback) ; un écran à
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
  /** Lecture ; `lost` : rien n'est revenu à cause du réseau. */
  const read = useCallback(async () => {
    for (;;) {
      const generation = screenGeneration();
      const startedAt = Date.now();
      const value = await load();
      // Compte ou exemples changés pendant la lecture : elle est refaite.
      if (generation === screenGeneration()) {
        return { value, lost: value === null && networkFailedSince(startedAt) };
      }
    }
  }, [load]);
  /** Affiche une lecture ; perdue, elle n'efface jamais un écran déjà rempli. */
  const apply = useCallback(
    (value: T, lost = false) => {
      if (lost && readScreenCache<T>(key)) return;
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
        void read().then(({ value, lost }) => {
          if (!active) return;
          if (!lost || attempt >= QUIET_RETRIES) apply(value, lost);
          const delay = RETRY_DELAYS_MS[attempt];
          if (delay === undefined || !(lost || waiting?.(value))) return;
          clearTimeout(timer);
          timer = setTimeout(() => run(attempt + 1), delay);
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
      const stopLive = onLiveChange(() => run(0));
      return () => {
        active = false;
        clearTimeout(timer);
        stopLive();
      };
    }, [read, waiting, apply, key]),
  );
  const reload = useCallback(async () => {
    const { value, lost } = await read();
    apply(value, lost);
  }, [read, apply]);
  // Action faite ou annulée ailleurs (ADR 0195) : l'écran affiché se recharge.
  useEffect(() => {
    if (typeof key !== "string") return;
    return onScreenInvalidated(key, () => void reload());
  }, [key, reload]);
  // Exemples ouverts ou quittés : l'écran d'attente, jamais les données de l'autre mode.
  useEffect(() => onScreensReset(() => setData(undefined)), []);
  return [data, reload] as const;
}

/**
 * Dernières données lues d'un écran de saisie : quoi que rende la relecture suivante, ce qui est
 * en train d'être rempli ne disparaît pas (F-377).
 */
export function useLastLoaded<T>(data: T | null | undefined): T | null | undefined {
  const [last, setLast] = useState<T | null>(null);
  if (data && data !== last) setLast(data);
  return data ?? last ?? data;
}
