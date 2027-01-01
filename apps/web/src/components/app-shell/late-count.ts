"use client";

import { useSyncExternalStore } from "react";

/**
 * Tâches en retard du conseiller (F-514) : comptées par ses écrans, montrées par le menu, qui est
 * posé autour d'eux.
 */
let count = 0;
const listeners = new Set<() => void>();

export function setLateCount(next: number) {
  if (next === count) return;
  count = next;
  for (const listener of listeners) listener();
}

export const useLateCount = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
    () => 0,
  );
