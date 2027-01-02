"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import type { AnyRoute } from "@/lib/route";

/** Écrans rendus par le serveur (liste filtrée du terrain) : navigation ordinaire. */
const SERVER = /^\/commercial\/prospects(\?|$)/;

/** Ouvre un écran de l'espace, tout de suite, sans passer par le serveur (ADR 0418). */
export function useOpen() {
  const router = useRouter();
  return useCallback(
    (href: string) => {
      if (SERVER.test(href)) return router.push(href as AnyRoute);
      window.history.pushState(null, "", href);
      window.scrollTo(0, 0);
    },
    [router],
  );
}
