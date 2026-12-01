"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, type ReactNode } from "react";
import { ScreenSwitch } from "@/components/app/screen-switch";
import { FRESH_MS, matchPath, type FoundScreen } from "@/components/app/screens";
import { commercialKey, commercialRefKey, storeCommercialViews } from "@/lib/commercial/queries";
import { fetchCommercialViews, type CommercialRef } from "@/lib/commercial/view-refs";
import { COMMERCIAL_SCREENS } from "./registry";
import type { CommercialScreenDef } from "./types";

/** Vues (`kind` ou `kind:id`) en cours de lecture d'avance. */
const reading = new Set<string>();

/** Vues lues d'avance au plus par écran : celles dont le lien est visible. */
const MAX_SIGHT = 12;

type QueryClient = ReturnType<typeof useQueryClient>;

function screenAt(pathname: string): FoundScreen<CommercialScreenDef> | null {
  for (const screen of COMMERCIAL_SCREENS) {
    const params = matchPath(screen.path, pathname);
    if (params) return { screen, params };
  }
  return null;
}

/** Vue pas encore lue, lue il y a plus de 30 s ou marquée à relire. */
function toRead(queryClient: QueryClient, ref: CommercialRef) {
  if (reading.has(commercialRefKey(ref))) return false;
  const state = queryClient.getQueryState(commercialKey(ref.kind, ref.id));
  if (state?.fetchStatus === "fetching") return false;
  return !state || state.isInvalidated || Date.now() - state.dataUpdatedAt >= FRESH_MS;
}

/** Lecture d'avance de plusieurs vues, en un seul aller-retour. */
function readAhead(queryClient: QueryClient, refs: CommercialRef[]) {
  if (refs.length === 0) return;
  const askedAt = Date.now();
  const keys = refs.map(commercialRefKey);
  for (const key of keys) reading.add(key);
  fetchCommercialViews(refs)
    .then(
      (loaded) => storeCommercialViews(queryClient, refs, loaded, askedAt),
      () => undefined,
    )
    .finally(() => {
      for (const key of keys) reading.delete(key);
    });
}

/**
 * Navigation sans serveur dans l'espace commercial (ADR 0418), comme dans les espaces pro et
 * client : les écrans du menu sont lus à l'ouverture, les fiches quand leur lien est à l'écran.
 */
export function CommercialScreenSwitch({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const onStart = useCallback(() => {
    for (const s of COMMERCIAL_SCREENS) void s.load();
    const refs = new Map<string, CommercialRef>();
    for (const s of COMMERCIAL_SCREENS) {
      if (!s.view || s.onSight || s.path.includes("[")) continue;
      const ref: CommercialRef = { kind: s.view };
      if (toRead(queryClient, ref)) refs.set(commercialRefKey(ref), ref);
    }
    readAhead(queryClient, [...refs.values()]);
  }, [queryClient]);

  const onSight = useCallback(
    (found: FoundScreen<CommercialScreenDef>[]) => {
      const refs = new Map<string, CommercialRef>();
      for (const { screen, params } of found) {
        if (refs.size >= MAX_SIGHT) break;
        if (!screen.view) continue;
        const param = params.id ?? params.slug;
        const ref: CommercialRef = param ? { kind: screen.view, id: param } : { kind: screen.view };
        if (toRead(queryClient, ref)) refs.set(commercialRefKey(ref), ref);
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
