"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { SavedNotice } from "@/components/app/saved-notice";
import { keepReads } from "@/lib/query/saved";

/**
 * Cache des données de l'espace connecté (mode appli, ADR 0405) : ce qui a été lu une fois
 * s'affiche aussitôt quand on y revient, puis se met à jour en arrière-plan.
 *
 * `owner` (F-506, ADR 0665) : compte à qui appartiennent ces lectures. Les écrans du menu sont alors
 * gardés dans ce navigateur et s'affichent dès l'ouverture suivante. Absent (administration, démos,
 * exemples) : rien n'est gardé sur l'appareil.
 */
export function QueryProvider({
  owner = null,
  children,
}: {
  owner?: string | null;
  children: ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Frais pendant 30 s : naviguer d'une période à l'autre ne relit pas tout.
            staleTime: 30_000,
            // Une matinée de travail : un onglet laissé de côté ne revient pas à l'écran de chargement.
            gcTime: 4 * 60 * 60_000,
            refetchOnWindowFocus: true,
            retry: 1,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {/* Avant les écrans : ils trouvent la mémoire déjà en place. */}
      {owner && <SavedReads key={owner} owner={owner} />}
      {children}
      {owner && <SavedNotice />}
    </QueryClientProvider>
  );
}

/**
 * Après la reprise de la page du serveur (pas pendant : elle a été dessinée sans ces données) et
 * avant les données de la page (`Seed`), qui arrivent dans un effet plus tardif.
 */
function SavedReads({ owner }: { owner: string }) {
  const queryClient = useQueryClient();
  useLayoutEffect(() => keepReads(queryClient, owner), [queryClient, owner]);
  return null;
}
