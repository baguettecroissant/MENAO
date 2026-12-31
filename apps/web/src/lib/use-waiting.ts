"use client";

import { useEffect, useState } from "react";

/** Retour de signature ou de paiement : relu toutes les 3 s, une minute au plus. */
export const WAITING_INTERVAL_MS = 3000;
export const WAITING_TRIES = 20;

/**
 * Attente d'un enregistrement (webhook) : vrai tant que `active`, une minute au plus. Ensuite les
 * boutons reviennent, pour ne jamais laisser le client bloqué (F-491).
 */
export function useWaiting(active: boolean): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setOver(true), WAITING_INTERVAL_MS * WAITING_TRIES);
    return () => clearTimeout(timer);
  }, [active]);
  return active && !over;
}
