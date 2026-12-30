"use client";

import type { TeamAccess } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, type ReactNode } from "react";
import { ScreenSwitch } from "@/components/app/screen-switch";
import { PageLoading } from "@/components/page-loading";
import { FRESH_MS, matchPath, type FoundScreen } from "@/components/app/screens";
import { adminKey, storeAdminViews } from "@/lib/admin/queries";
import { adminRefKey, fetchAdminViews, type AdminRef } from "@/lib/admin/view-refs";
import { adminScreensFor } from "./registry";
import type { AdminScreenDef } from "./types";

/** Vues (`adminRefKey`) en cours de lecture d'avance. */
const reading = new Set<string>();

/** Vues lues d'avance au plus par écran : celles dont le lien est visible. */
const MAX_SIGHT = 12;

type QueryClient = ReturnType<typeof useQueryClient>;

/** Vue pas encore lue, lue il y a plus de 30 s ou marquée à relire. */
function toRead(queryClient: QueryClient, ref: AdminRef) {
  if (reading.has(adminRefKey(ref))) return false;
  const state = queryClient.getQueryState(adminKey(ref.kind, ref.id, ref.search));
  if (state?.fetchStatus === "fetching") return false;
  return !state || state.isInvalidated || Date.now() - state.dataUpdatedAt >= FRESH_MS;
}

/** Vues lues au plus par aller-retour (limite de la lecture, `read-views.ts`). */
const PER_READ = 16;

/** Lecture d'avance de plusieurs vues, par aller-retours de 16 vues au plus. */
function readAhead(queryClient: QueryClient, refs: AdminRef[]) {
  for (let start = 0; start < refs.length; start += PER_READ) {
    const chunk = refs.slice(start, start + PER_READ);
    const askedAt = Date.now();
    const keys = chunk.map(adminRefKey);
    for (const key of keys) reading.add(key);
    fetchAdminViews(chunk)
      .then(
        (loaded) => storeAdminViews(queryClient, chunk, loaded, askedAt),
        () => undefined,
      )
      .finally(() => {
        for (const key of keys) reading.delete(key);
      });
  }
}

/**
 * Navigation sans serveur dans l'administration (ADR 0419), comme dans les espaces pro, client et
 * commercial : seuls les écrans ouverts par les droits sont affichés par le navigateur ; les rubriques du
 * menu sont lues à l'ouverture, les fiches et les pages moins fréquentes quand leur lien est à
 * l'écran. Les liens de filtre, de recherche et de pagination changent l'adresse sur place.
 */
export function AdminScreenSwitch({
  access,
  children,
}: {
  access: TeamAccess;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const screens = useMemo(() => adminScreensFor(access), [access]);

  const screenAt = useCallback(
    (pathname: string): FoundScreen<AdminScreenDef> | null => {
      for (const screen of screens) {
        const params = matchPath(screen.path, pathname);
        if (params) return { screen, params };
      }
      return null;
    },
    [screens],
  );

  const onStart = useCallback(() => {
    for (const s of screens) void s.load();
    const refs = new Map<string, AdminRef>();
    for (const s of screens) {
      if (!s.view || s.onSight || s.path.includes("[")) continue;
      const ref: AdminRef = { kind: s.view };
      if (toRead(queryClient, ref)) refs.set(adminRefKey(ref), ref);
    }
    readAhead(queryClient, [...refs.values()]);
  }, [queryClient, screens]);

  const onSight = useCallback(
    (found: FoundScreen<AdminScreenDef>[]) => {
      const refs = new Map<string, AdminRef>();
      for (const { screen, params } of found) {
        if (refs.size >= MAX_SIGHT) break;
        if (!screen.view || screen.ahead === false) continue;
        const ref: AdminRef = params.id
          ? { kind: screen.view, id: params.id }
          : { kind: screen.view };
        if (toRead(queryClient, ref)) refs.set(adminRefKey(ref), ref);
      }
      readAhead(queryClient, [...refs.values()]);
    },
    [queryClient],
  );

  return (
    <ScreenSwitch
      screenAt={screenAt}
      onStart={onStart}
      onSight={onSight}
      loading={<PageLoading inMain />}
    >
      {children}
    </ScreenSwitch>
  );
}
