"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

/**
 * Cache des données de l'espace connecté (mode appli, ADR 0405) : ce qui a été lu une fois
 * s'affiche aussitôt quand on y revient, puis se met à jour en arrière-plan.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Frais pendant 30 s : naviguer d'une période à l'autre ne relit pas tout.
            staleTime: 30_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: true,
            retry: 1,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
