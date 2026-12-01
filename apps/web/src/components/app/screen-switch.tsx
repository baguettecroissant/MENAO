"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { whenIdle, type BaseScreen, type FoundScreen } from "./screens";

const noSubscription = () => () => undefined;

/**
 * Liens visibles à l'écran (ou juste en dessous) vers un écran du registre : ceux qu'on a le plus
 * de chances d'ouvrir (ADR 0415).
 */
function visibleScreens<S extends BaseScreen>(
  screenAt: (pathname: string) => FoundScreen<S> | null,
) {
  const found = new Map<string, FoundScreen<S>>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const box = link.getBoundingClientRect();
    if (box.width === 0 || box.bottom < 0 || box.top > window.innerHeight * 1.5) continue;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || found.has(url.pathname)) continue;
    const screen = screenAt(url.pathname);
    if (screen) found.set(url.pathname, screen);
  }
  return [...found.values()];
}

/**
 * Navigation sans serveur (ADR 0413), comme dans l'application native : pour une adresse qui a
 * son écran, le navigateur l'affiche lui-même, depuis le cache, sans demander la page au serveur.
 * Les autres adresses gardent la page préparée par le serveur (`children`).
 *
 * - Un clic sur un lien vers un écran change l'adresse sur place (`history.pushState`, suivi par
 *   Next) : aucun aller-retour.
 * - `onStart` : code et données lus d'avance une fois l'espace affiché.
 * - `onSight` : écrans dont le lien est à l'écran, une fois l'écran affiché puis un peu plus tard
 *   (liste arrivée entre-temps).
 *
 * `screenAt`, `onStart` et `onSight` doivent rester les mêmes d'un rendu à l'autre (useCallback).
 */
export function ScreenSwitch<S extends BaseScreen>({
  children,
  screenAt,
  onStart,
  onSight,
}: {
  children: ReactNode;
  screenAt: (pathname: string) => FoundScreen<S> | null;
  onStart: () => void;
  onSight: (screens: FoundScreen<S>[]) => void;
}) {
  const pathname = usePathname();
  const found = screenAt(pathname);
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
      if (url.origin !== window.location.origin || !screenAt(url.pathname)) return;
      event.preventDefault();
      const next = url.pathname + url.search + url.hash;
      const current = window.location.pathname + window.location.search + window.location.hash;
      const newPage = url.pathname !== window.location.pathname;
      if (next !== current) window.history.pushState(null, "", next);
      if (url.hash) {
        // Repère dans la page (`#semaine-…`) : cherché une fois l'écran redessiné.
        const id = decodeURIComponent(url.hash.slice(1));
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()),
        );
      } else if (newPage) {
        window.scrollTo(0, 0);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [screenAt]);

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

  // Code et données des écrans chargés d'avance, quand le navigateur est disponible.
  useEffect(() => whenIdle(onStart), [onStart]);

  // Écrans dont le lien est à l'écran : lus d'avance une fois l'écran affiché, puis un peu plus
  // tard pour une liste arrivée entre-temps (ADR 0415). Les ouvrir est alors immédiat.
  useEffect(() => {
    const read = () => onSight(visibleScreens(screenAt));
    const first = whenIdle(read, 800);
    const second = whenIdle(read, 3000);
    return () => {
      first();
      second();
    };
  }, [pathname, screenAt, onSight]);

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
