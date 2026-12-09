/**
 * Signal « quelque chose a changé » (F-263, lot 2 du test de A à Z) : un changement poussé par
 * la base (temps réel) ou le retour de l'application au premier plan prévient les écrans affichés,
 * qui relisent leurs données, et les pastilles. Les signaux rapprochés sont regroupés.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Délai de regroupement : une signature déclenche plusieurs changements d'affilée. */
export const LIVE_DEBOUNCE_MS = 400;

export function onLiveChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Prévient les écrans, une seule fois pour une rafale de changements. */
export function emitLiveChange(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    for (const listener of [...listeners]) listener();
  }, LIVE_DEBOUNCE_MS);
}
