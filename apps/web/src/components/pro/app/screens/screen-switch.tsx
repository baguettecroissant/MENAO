"use client";

import { teamCan } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { ficheKey, storeFiches } from "@/lib/artisan/fiche-queries";
import type { FicheRef } from "@/lib/artisan/fiche-views-actions";
import { MENU_VIEW_KEYS } from "@/lib/artisan/menu-queries";
import {
  refreshMenuViews,
  type MenuViewName,
  type MenuViews,
} from "@/lib/artisan/menu-views-actions";
import { refreshOnSight } from "@/lib/artisan/sight-actions";
import { createClient } from "@/lib/supabase/client";
import { useProSpace, type ProSpace } from "../space-context";
import { SCREENS, matchPath, type ScreenDef } from "./registry";

/** Une vue lue il y a moins de 30 s n'est pas relue d'avance. */
const VIEW_FRESH_MS = 30_000;

/** Fiches lues d'avance au plus par écran : celles dont le lien est visible (ADR 0415). */
const MAX_VISIBLE_FICHES = 12;

/** Fiches (`kind:id`) et vues (`vue:nom`) en cours de lecture d'avance. */
const reading = new Set<string>();

const allowed = (screen: ScreenDef, space: ProSpace) =>
  !screen.permission || teamCan(space.teamPosition, screen.permission);

const noSubscription = () => () => undefined;

/** Écran de l'adresse et ses paramètres (`[id]`), s'il existe et qu'il est permis. */
function screenAt(pathname: string, space: ProSpace) {
  for (const screen of SCREENS) {
    const params = matchPath(screen.path, pathname);
    if (params && allowed(screen, space)) return { screen, params };
  }
  return null;
}

/** Vue lue il y a moins de 30 s (ou en cours de lecture) : pas relue d'avance. */
function viewFresh(queryClient: ReturnType<typeof useQueryClient>, name: MenuViewName) {
  const state = queryClient.getQueryState(MENU_VIEW_KEYS[name]);
  return (
    state?.fetchStatus === "fetching" ||
    Date.now() - (state?.dataUpdatedAt ?? 0) < VIEW_FRESH_MS ||
    reading.has(`vue:${name}`)
  );
}

/** Range les vues lues, sauf si une lecture plus récente a eu lieu depuis la demande. */
function storeViews(
  queryClient: ReturnType<typeof useQueryClient>,
  loaded: MenuViews,
  askedAt: number,
) {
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
 * Ce dont le lien est visible à l'écran (ou juste en dessous) et pas encore lu, ou lu il y a plus
 * de 30 s : fiches à identifiant (ADR 0415) et vues des écrans moins visités (ADR 0416), celles
 * qu'on a le plus de chances d'ouvrir.
 */
function visibleTargets(space: ProSpace, queryClient: ReturnType<typeof useQueryClient>) {
  const refs = new Map<string, FicheRef>();
  const views = new Set<MenuViewName>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (refs.size >= MAX_VISIBLE_FICHES) break;
    const box = link.getBoundingClientRect();
    if (box.width === 0 || box.bottom < 0 || box.top > window.innerHeight * 1.5) continue;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) continue;
    const found = screenAt(url.pathname, space);
    if (!found) continue;
    const { view, onSight, fiche: kind } = found.screen;
    if (view && onSight && !viewFresh(queryClient, view)) views.add(view);
    const id = found.params.id;
    if (!kind || !id || reading.has(`${kind}:${id}`)) continue;
    const state = queryClient.getQueryState(ficheKey(kind, id));
    if (state?.fetchStatus === "fetching") continue;
    if (state && !state.isInvalidated && Date.now() - state.dataUpdatedAt < VIEW_FRESH_MS) {
      continue;
    }
    refs.set(`${kind}:${id}`, { kind, id });
  }
  return { fiches: [...refs.values()], views: [...views] };
}

/** Rappel quand le navigateur est disponible ; renvoie de quoi l'annuler. */
function whenIdle(run: () => void, delay = 0) {
  let idle: number | null = null;
  const timer = window.setTimeout(() => {
    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(run, { timeout: 2000 });
    } else {
      run();
    }
  }, delay);
  return () => {
    window.clearTimeout(timer);
    if (idle !== null) window.cancelIdleCallback(idle);
  };
}

/**
 * Navigation sans serveur dans l'espace pro (ADR 0413), comme dans l'application native : pour
 * une adresse qui a son écran, le navigateur l'affiche lui-même, depuis le cache, sans demander
 * la page au serveur. Les autres adresses gardent la page préparée par le serveur (`children`).
 *
 * - Un clic sur un lien vers un écran change l'adresse sur place (`history.pushState`, suivi par
 *   Next) : aucun aller-retour.
 * - Le code et les données des écrans sont chargés d'avance, une fois l'espace affiché.
 * - Les droits restent vérifiés par la base (RLS) ; un écran refusé à la place dans l'équipe
 *   repasse par le serveur, qui redirige.
 */
export function ScreenSwitch({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const space = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const found = screenAt(pathname, space);
  const screen = found?.screen ?? null;
  // Au chargement de la page, le navigateur reprend d'abord ce que le serveur a dessiné (le
  // squelette) : l'écran ne s'affiche qu'ensuite, même si ses données sont déjà dans le cache.
  const started = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );

  // Liens vers un écran : changement d'adresse sur place, avant le routeur de Next (qui laisse
  // passer un clic déjà traité).
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return;
      if (link.target && link.target !== "_self") return;
      // Liens qui changent déjà l'adresse eux-mêmes (filtres de la Bibliothèque).
      if (link.dataset.nav === "local") return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || !screenAt(url.pathname, space)) return;
      event.preventDefault();
      const next = url.pathname + url.search + url.hash;
      const current = window.location.pathname + window.location.search + window.location.hash;
      if (next === current) return;
      const newPage = url.pathname !== window.location.pathname;
      window.history.pushState(null, "", next);
      if (newPage) window.scrollTo(0, 0);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [space]);

  // Titre de l'onglet : celui de l'écran ; en le quittant, celui de la dernière page du serveur.
  const serverTitle = useRef<string | null>(null);
  const title = screen?.title ?? null;
  useEffect(() => {
    if (title !== null) {
      serverTitle.current ??= document.title;
      document.title = title;
    } else if (serverTitle.current !== null) {
      document.title = serverTitle.current;
      serverTitle.current = null;
    }
  }, [title]);

  // Code et données des écrans chargés d'avance, quand le navigateur est disponible : lectures
  // directes dans Supabase, et les vues du serveur en un seul aller-retour.
  useEffect(() => {
    const run = () => {
      const screens = SCREENS.filter((s) => allowed(s, space));
      for (const s of screens) {
        void s.load();
        s.preload?.({ queryClient, supabase, space });
      }
      // Écrans du menu seulement : les autres sont lus quand leur lien est à l'écran.
      const views = screens.flatMap((s) =>
        s.view && !s.onSight && !viewFresh(queryClient, s.view) ? [s.view] : [],
      );
      if (views.length === 0) return;
      const askedAt = Date.now();
      refreshMenuViews(views).then(
        (loaded) => storeViews(queryClient, loaded, askedAt),
        () => undefined,
      );
    };
    return whenIdle(run);
  }, [queryClient, supabase, space]);

  // Fiches et écrans dont le lien est à l'écran : lus d'avance en un seul aller-retour, une fois
  // l'écran affiché, puis un peu plus tard pour une liste arrivée entre-temps (ADR 0415, 0416).
  // Ouvrir l'un d'eux est alors immédiat.
  useEffect(() => {
    const read = () => {
      const { fiches, views } = visibleTargets(space, queryClient);
      if (fiches.length === 0 && views.length === 0) return;
      const askedAt = Date.now();
      const keys = [...fiches.map((r) => `${r.kind}:${r.id}`), ...views.map((v) => `vue:${v}`)];
      for (const key of keys) reading.add(key);
      refreshOnSight(fiches, views)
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
    };
    const first = whenIdle(read, 800);
    const second = whenIdle(read, 3000);
    return () => {
      first();
      second();
    };
  }, [pathname, queryClient, space]);

  const Screen = screen?.Screen;
  return (
    <>
      {Screen &&
        (started ? (
          <Suspense fallback={<PageLoading />}>
            {/* Une adresse, un écran : rien ne passe d'une fiche à l'autre (saisie en cours…). */}
            <Screen key={pathname} params={found?.params ?? {}} />
          </Suspense>
        ) : (
          <PageLoading />
        ))}
      {/* Page du serveur : cachée tant qu'un écran du navigateur est affiché (elle peut porter ses
          données, rangées dans le cache). */}
      <div className={Screen ? "hidden" : "contents"}>{children}</div>
    </>
  );
}
