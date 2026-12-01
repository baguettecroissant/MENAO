"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, type ReactNode } from "react";
import { ScreenSwitch } from "@/components/app/screen-switch";
import { FRESH_MS, matchPath, type FoundScreen } from "@/components/app/screens";
import { clientKey, clientRefKey, storeClientViews } from "@/lib/client/queries";
import { refreshClientViews, type ClientRef } from "@/lib/client/view-actions";
import { CLIENT_SCREENS, type ClientScreenDef } from "./registry";

/** Vues (`kind` ou `kind:id`) en cours de lecture d'avance. */
const reading = new Set<string>();

/** Vues lues d'avance au plus par écran : celles dont le lien est visible. */
const MAX_SIGHT = 12;

type QueryClient = ReturnType<typeof useQueryClient>;

function screenAt(pathname: string): FoundScreen<ClientScreenDef> | null {
  for (const screen of CLIENT_SCREENS) {
    const params = matchPath(screen.path, pathname);
    if (params) return { screen, params };
  }
  return null;
}

/** Vue pas encore lue, lue il y a plus de 30 s ou marquée à relire. */
function toRead(queryClient: QueryClient, ref: ClientRef) {
  if (reading.has(clientRefKey(ref))) return false;
  const state = queryClient.getQueryState(clientKey(ref.kind, ref.id));
  if (state?.fetchStatus === "fetching") return false;
  return !state || state.isInvalidated || Date.now() - state.dataUpdatedAt >= FRESH_MS;
}

/** Lecture d'avance de plusieurs vues, en un seul aller-retour. */
function readAhead(queryClient: QueryClient, refs: ClientRef[]) {
  if (refs.length === 0) return;
  const askedAt = Date.now();
  const keys = refs.map(clientRefKey);
  for (const key of keys) reading.add(key);
  refreshClientViews(refs)
    .then(
      (loaded) => storeClientViews(queryClient, refs, loaded, askedAt),
      () => undefined,
    )
    .finally(() => {
      for (const key of keys) reading.delete(key);
    });
}

/**
 * Navigation sans serveur dans l'espace client (ADR 0417), comme dans l'espace pro : accueil,
 * messages et documents lus à l'ouverture ; chantiers, devis et conversations lus quand leur lien
 * est à l'écran. Les paiements et les signatures restent des pages du serveur.
 */
export function ClientScreenSwitch({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const onStart = useCallback(() => {
    for (const s of CLIENT_SCREENS) void s.load();
    readAhead(
      queryClient,
      CLIENT_SCREENS.flatMap((s) =>
        !s.onSight && toRead(queryClient, { kind: s.view }) ? [{ kind: s.view }] : [],
      ),
    );
  }, [queryClient]);

  const onSight = useCallback(
    (found: FoundScreen<ClientScreenDef>[]) => {
      const refs = new Map<string, ClientRef>();
      for (const { screen, params } of found) {
        if (refs.size >= MAX_SIGHT) break;
        const ref: ClientRef = params.id
          ? { kind: screen.view, id: params.id }
          : { kind: screen.view };
        if (toRead(queryClient, ref)) refs.set(clientRefKey(ref), ref);
      }
      readAhead(queryClient, [...refs.values()]);
    },
    [queryClient],
  );

  return (
    <ScreenSwitch screenAt={screenAt} onStart={onStart} onSight={onSight}>
      {children}
    </ScreenSwitch>
  );
}
