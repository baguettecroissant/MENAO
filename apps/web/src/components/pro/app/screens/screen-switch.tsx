"use client";

import { teamCan } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { MENU_VIEW_KEYS } from "@/lib/artisan/menu-queries";
import { refreshMenuViews, type MenuViewName } from "@/lib/artisan/menu-views-actions";
import { createClient } from "@/lib/supabase/client";
import { useProSpace, type ProSpace } from "../space-context";
import { SCREENS, type ScreenDef } from "./registry";

/** Une vue lue il y a moins de 30 s n'est pas relue d'avance. */
const VIEW_FRESH_MS = 30_000;

const allowed = (screen: ScreenDef, space: ProSpace) =>
  !screen.permission || teamCan(space.teamPosition, screen.permission);

const noSubscription = () => () => undefined;

const screenAt = (pathname: string, space: ProSpace) =>
  SCREENS.find((s) => s.path === pathname && allowed(s, space)) ?? null;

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
  const screen = screenAt(pathname, space);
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
      const fresh = (name: MenuViewName) =>
        Date.now() - (queryClient.getQueryState(MENU_VIEW_KEYS[name])?.dataUpdatedAt ?? 0) <
        VIEW_FRESH_MS;
      const views = screens.flatMap((s) => (s.view && !fresh(s.view) ? [s.view] : []));
      if (views.length === 0) return;
      const askedAt = Date.now();
      refreshMenuViews(views).then(
        (loaded) => {
          for (const name of views) {
            const data = loaded[name];
            // Une lecture plus récente (page, écran ouvert entre-temps) garde la priorité.
            const updatedAt = queryClient.getQueryState(MENU_VIEW_KEYS[name])?.dataUpdatedAt ?? 0;
            if (data !== undefined && updatedAt < askedAt) {
              queryClient.setQueryData(MENU_VIEW_KEYS[name], data);
            }
          }
        },
        () => undefined,
      );
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(run, 300);
    return () => window.clearTimeout(id);
  }, [queryClient, supabase, space]);

  const Screen = screen?.Screen;
  return (
    <>
      {Screen &&
        (started ? (
          <Suspense fallback={<PageLoading />}>
            <Screen />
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
