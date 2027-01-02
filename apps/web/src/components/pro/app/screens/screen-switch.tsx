"use client";

import { teamCan } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState, type ReactNode } from "react";
import { ScreenSwitch as AppScreenSwitch } from "@/components/app/screen-switch";
import {
  FRESH_MS,
  inSightFirst,
  matchPath,
  readInTurn,
  type FoundScreen,
} from "@/components/app/screens";
import { ficheKey, ficheQuery, storeFiches } from "@/lib/artisan/fiche-queries";
import { MENU_VIEW_KEYS } from "@/lib/artisan/menu-queries";
import {
  fetchProViews,
  readView,
  type FicheRef,
  type MenuViewName,
  type MenuViews,
} from "@/lib/artisan/view-refs";
import { createClient } from "@/lib/supabase/client";
import { useProSpace, type ProSpace } from "../space-context";
import { SCREENS, type ScreenDef } from "./registry";

/** Fiches lues d'avance au plus par écran : celles dont le lien est visible (ADR 0415). */
const MAX_VISIBLE_FICHES = 12;

/** Fiches (`kind:id`) et vues (`vue:nom`) en cours de lecture d'avance. */
const reading = new Set<string>();

type QueryClient = ReturnType<typeof useQueryClient>;

const allowed = (screen: ScreenDef, space: ProSpace) =>
  (!screen.permission || teamCan(space.teamPosition, screen.permission)) &&
  // Logiciel seul (F-515) : la page du serveur renvoie à l'accueil.
  !(space.software && (screen.permission === "storefront" || screen.path === "/pro/demandes"));

/** Écran de l'adresse et ses paramètres (`[id]`), s'il existe et qu'il est permis. */
function screenAt(pathname: string, space: ProSpace): FoundScreen<ScreenDef> | null {
  for (const screen of SCREENS) {
    const params = matchPath(screen.path, pathname);
    if (params && allowed(screen, space)) return { screen, params };
  }
  return null;
}

/** Vue lue il y a moins de 30 s (ou en cours de lecture) : pas relue d'avance. */
function viewFresh(queryClient: QueryClient, name: MenuViewName) {
  const state = queryClient.getQueryState(MENU_VIEW_KEYS[name]);
  return (
    state?.fetchStatus === "fetching" ||
    (!state?.isInvalidated && Date.now() - (state?.dataUpdatedAt ?? 0) < FRESH_MS) ||
    reading.has(`vue:${name}`)
  );
}

/** Range les vues lues, sauf si une lecture plus récente a eu lieu depuis la demande. */
function storeViews(queryClient: QueryClient, loaded: MenuViews, askedAt: number) {
  for (const name of Object.keys(loaded) as MenuViewName[]) {
    const data = loaded[name];
    // Une lecture plus récente (page, écran ouvert entre-temps) garde la priorité.
    const updatedAt = queryClient.getQueryState(MENU_VIEW_KEYS[name])?.dataUpdatedAt ?? 0;
    if (data !== undefined && updatedAt < askedAt) {
      queryClient.setQueryData(MENU_VIEW_KEYS[name], data);
    }
  }
}

/**
 * Ce qui, parmi les écrans dont le lien est visible, n'est pas encore lu ou l'a été il y a plus
 * de 30 s : fiches à identifiant (ADR 0415) et vues des écrans moins visités (ADR 0416).
 */
function sightTargets(found: FoundScreen<ScreenDef>[], queryClient: QueryClient) {
  const refs = new Map<string, FicheRef>();
  const views = new Set<MenuViewName>();
  for (const { screen, params } of found) {
    if (refs.size >= MAX_VISIBLE_FICHES) break;
    const { view, onSight, fiche: kind } = screen;
    if (view && onSight && !viewFresh(queryClient, view)) views.add(view);
    const id = params.id;
    if (!kind || !id || reading.has(`${kind}:${id}`)) continue;
    const state = queryClient.getQueryState(ficheKey(kind, id));
    if (state?.fetchStatus === "fetching") continue;
    if (state && !state.isInvalidated && Date.now() - state.dataUpdatedAt < FRESH_MS) continue;
    refs.set(`${kind}:${id}`, { kind, id });
  }
  return { fiches: [...refs.values()], views: [...views] };
}

/** Lecture d'une vue du menu dans le cache, sans effet si elle est fraîche ou déjà en cours. */
const readMenuView = (queryClient: QueryClient, name: MenuViewName) =>
  queryClient.prefetchQuery({ queryKey: MENU_VIEW_KEYS[name], queryFn: () => readView(name) });

/**
 * Navigation sans serveur dans l'espace pro (ADR 0413 à 0416) : l'aiguillage commun, avec le
 * registre de l'espace pro, les droits de la place dans l'équipe et les lectures d'avance.
 *
 * - À l'ouverture de l'espace : code de tous les écrans, puis leurs données, quelques écrans à la
 *   fois, le menu d'abord (F-506). Chaque vue a sa propre lecture : l'écran ouvert entre-temps
 *   n'attend que la sienne.
 * - Lien survolé ou touché : ses données, tout de suite.
 * - Liens visibles : fiches et écrans moins visités, en un seul aller-retour.
 * - Les droits restent vérifiés par la base (RLS) ; un écran refusé à la place dans l'équipe
 *   repasse par le serveur, qui redirige.
 */
export function ScreenSwitch({ children }: { children: ReactNode }) {
  const space = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);

  const at = useCallback((pathname: string) => screenAt(pathname, space), [space]);

  /** Code et données d'un écran ; `id` pour une fiche. */
  const read = useCallback(
    (s: ScreenDef, id?: string) => {
      void s.load();
      return Promise.all([
        s.preload?.({ queryClient, supabase, space }),
        s.view && readMenuView(queryClient, s.view),
        s.fiche && id && queryClient.prefetchQuery(ficheQuery(queryClient, s.fiche, id)),
      ]);
    },
    [queryClient, supabase, space],
  );

  const onStart = useCallback(
    (visible: string[]) => {
      const screens = SCREENS.filter((s) => allowed(s, space));
      for (const s of screens) void s.load();
      // Écrans du menu seulement : les autres sont lus quand leur lien est à l'écran.
      const menu = screens.filter((s) => s.preload || (s.view && !s.onSight));
      return readInTurn(inSightFirst(menu, visible).map((s) => () => read(s)));
    },
    [read, space],
  );

  const onAim = useCallback(
    ({ screen, params }: FoundScreen<ScreenDef>) => void read(screen, params.id),
    [read],
  );

  const onSight = useCallback(
    (found: FoundScreen<ScreenDef>[]) => {
      const { fiches, views } = sightTargets(found, queryClient);
      if (fiches.length === 0 && views.length === 0) return;
      const askedAt = Date.now();
      const keys = [...fiches.map((r) => `${r.kind}:${r.id}`), ...views.map((v) => `vue:${v}`)];
      for (const key of keys) reading.add(key);
      fetchProViews({ fiches, views })
        .then(
          (loaded) => {
            storeFiches(queryClient, loaded.fiches, askedAt);
            storeViews(queryClient, loaded.views, askedAt);
          },
          () => undefined,
        )
        .finally(() => {
          for (const key of keys) reading.delete(key);
        });
    },
    [queryClient],
  );

  return (
    <AppScreenSwitch screenAt={at} onStart={onStart} onAim={onAim} onSight={onSight}>
      {children}
    </AppScreenSwitch>
  );
}
