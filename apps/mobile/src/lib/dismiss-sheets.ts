import { useEffect, useEffectEvent } from "react";

const listeners = new Set<() => void>();

/** Ferme ce qui recouvre l'écran avant d'ouvrir une notification touchée (F-381). */
export function dismissSheets(): void {
  for (const close of [...listeners]) close();
}

/**
 * Fenêtre au-dessus de l'écran (feuille, photo, aperçu) : fermée quand une notification en ouvre
 * un autre ; elle restait devant.
 */
export function useDismissable(visible: boolean, close: () => void): void {
  const onDismiss = useEffectEvent(close);
  useEffect(() => {
    if (!visible) return;
    const listener = () => onDismiss();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [visible]);
}
