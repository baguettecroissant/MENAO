"use client";

import { useSyncExternalStore } from "react";

/** Vrai quand la requête de média correspond ; toujours faux au serveur et au premier rendu. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
