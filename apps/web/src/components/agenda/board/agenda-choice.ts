"use client";

import { useSyncExternalStore } from "react";

const EVENT = "menao-agenda-choix";
const keyOf = (userId: string) => `menao_agenda_${userId}`;

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(userId: string | null): string {
  if (!userId) return "";
  try {
    return localStorage.getItem(keyOf(userId)) ?? "";
  } catch {
    return "";
  }
}

/**
 * Agenda choisi (F-493) : « Toute l'entreprise » (vide), « Mes rendez-vous » ou une personne de
 * l'équipe. Gardé sur l'appareil, par compte.
 */
export function useAgendaChoice(userId: string | null): [string, (choice: string) => void] {
  const choice = useSyncExternalStore(
    subscribe,
    () => read(userId),
    () => "",
  );
  const choose = (next: string) => {
    if (!userId) return;
    try {
      localStorage.setItem(keyOf(userId), next);
    } catch {
      // Stockage refusé par le navigateur : l'agenda reste sur toute l'entreprise.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [choice, choose];
}
