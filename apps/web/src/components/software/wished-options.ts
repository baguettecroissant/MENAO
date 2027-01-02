"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Options choisies sur la page du logiciel : gardées dans l'onglet, elles sont déjà cochées au
 * moment de payer. Simple préférence : le montant et les prix viennent toujours de la base.
 */
const KEY = "menao-logiciel-options";
const listeners = new Set<() => void>();
/** Repli quand le navigateur refuse le stockage. */
let memory = "";

function read(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const split = (stored: string) => stored.split(",").filter(Boolean);

export function wishOption(code: string, wished: boolean) {
  const others = split(read()).filter((other) => other !== code);
  memory = (wished ? [...others, code] : others).join(",");
  try {
    window.sessionStorage.setItem(KEY, memory);
  } catch {
    // Le choix reste en mémoire le temps de la visite.
  }
  listeners.forEach((listener) => listener());
}

export function useWishedOptions(): string[] {
  const stored = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => split(stored), [stored]);
}
