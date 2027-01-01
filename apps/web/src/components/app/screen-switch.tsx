"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { seedReadyStore } from "@/lib/query/seed";
import { whenIdle, type BaseScreen, type FoundScreen } from "./screens";
import { ScreenGuard } from "./space-error";

const noSubscription = () => () => undefined;

/** Après l'envoi d'un formulaire, temps laissé à sa réponse avant toute lecture d'avance. */
const SENDING_MS = 10_000;

/** Souris posée sur un lien : au-delà, ce n'est plus un simple passage. */
const HOVER_MS = 60;

/** Écran vers lequel mène ce lien, s'il s'ouvre dans cet onglet et fait partie du registre. */
function linkedScreen<S extends BaseScreen>(
  target: EventTarget | null,
  screenAt: (pathname: string) => FoundScreen<S> | null,
) {
  const link = (target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return null;
  if (link.target && link.target !== "_self") return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname === window.location.pathname)
    return null;
  return screenAt(url.pathname);
}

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
 * - `onStart` : code et données lus d'avance une fois l'espace affiché, les écrans dont le lien est
 *   visible d'abord.
 * - `onAim` : lien survolé, touché ou atteint au clavier. Son écran est lu tout de suite, sans
 *   attendre son tour (F-506).
 * - `onSight` : écrans dont le lien est à l'écran, une fois l'écran affiché puis un peu plus tard
 *   (liste arrivée entre-temps).
 *
 * `screenAt`, `onStart`, `onAim` et `onSight` doivent rester les mêmes d'un rendu à l'autre (useCallback).
 */
export function ScreenSwitch<S extends BaseScreen>({
  children,
  screenAt,
  onStart,
  onAim,
  onSight,
  loading = <PageLoading />,
}: {
  children: ReactNode;
  /** Écran de chargement (`<PageLoading inMain />` quand la coque porte déjà le <main>). */
  loading?: ReactNode;
  screenAt: (pathname: string) => FoundScreen<S> | null;
  /** Lectures d'avance ; renvoie de quoi les arrêter, si elles se suivent. */
  onStart: (visible: string[]) => (() => void) | void;
  onAim?: (screen: FoundScreen<S>) => void;
  onSight: (screens: FoundScreen<S>[]) => void;
}) {
  const pathname = usePathname();
  const found = screenAt(pathname);
  const screen = found?.screen ?? null;
  // Au chargement de la page, le navigateur reprend d'abord ce que le serveur a dessiné (le
  // squelette) : l'écran ne s'affiche qu'ensuite, même si ses données sont déjà dans le cache.
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  // Ouverture directe : l'écran démarre une fois les données du serveur rangées (pas de 2e lecture).
  const seeded = useSyncExternalStore(seedReadyStore.subscribe, seedReadyStore.get, () => false);
  const started = hydrated && seeded;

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

  // Formulaires de recherche (GET) vers un écran (listes de l'administration) : l'adresse change
  // sur place, comme pour un lien. Écouté après React : un formulaire qui traite lui-même son envoi
  // (`preventDefault`) est laissé tel quel ; une action serveur n'est pas un envoi GET.
  useEffect(() => {
    const onSubmit = (event: SubmitEvent) => {
      if (event.defaultPrevented) return;
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if ((form.getAttribute("method") ?? "get").toLowerCase() !== "get") return;
      if (form.target && form.target !== "_self") return;
      if (form.dataset.nav === "local") return;
      const submitter = event.submitter;
      if (submitter?.hasAttribute("formaction") || submitter?.hasAttribute("formmethod")) return;
      const url = new URL(form.action, window.location.href);
      if (url.origin !== window.location.origin || !screenAt(url.pathname)) return;
      const search = new URLSearchParams();
      for (const [name, value] of new FormData(form, submitter)) {
        if (typeof value === "string") search.append(name, value);
      }
      event.preventDefault();
      const query = search.toString();
      const next = url.pathname + (query ? `?${query}` : "");
      if (next !== window.location.pathname + window.location.search) {
        window.history.pushState(null, "", next);
      }
    };
    document.addEventListener("submit", onSubmit);
    return () => document.removeEventListener("submit", onSubmit);
  }, [screenAt]);

  // Titre de l'onglet : celui de l'écran ; en le quittant, celui de la dernière page du serveur.
  // Si la page du serveur a déjà posé son propre titre (navigation vers « Outils » par exemple), on
  // ne remet pas l'ancien par-dessus (ADR 0510).
  const serverTitle = useRef<string | null>(null);
  const shownTitle = useRef<string | null>(null);
  const title = screen?.title ?? null;
  useEffect(() => {
    if (title !== null) {
      serverTitle.current ??= document.title;
      document.title = title;
      shownTitle.current = title;
    } else if (serverTitle.current !== null) {
      if (document.title === shownTitle.current) document.title = serverTitle.current;
      serverTitle.current = null;
      shownTitle.current = null;
    }
  }, [title]);

  // Un formulaire part : les lectures d'avance attendent. Les actions du serveur passent l'une après
  // l'autre ; placée derrière un départ vers Stripe, une lecture viserait l'adresse de Stripe.
  const sentAt = useRef(0);
  useEffect(() => {
    const onSubmit = () => {
      sentAt.current = Date.now();
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  // Code et données des écrans chargés d'avance, quand le navigateur est disponible.
  useEffect(() => {
    const start = () => {
      if (Date.now() - sentAt.current < SENDING_MS) cancel = whenIdle(start, SENDING_MS);
      else
        cancel =
          onStart(visibleScreens(screenAt).map((found) => found.screen.path)) ?? (() => undefined);
    };
    let cancel = whenIdle(start);
    return () => cancel();
  }, [onStart, screenAt]);

  // Lien survolé, touché ou atteint au clavier : l'écran se prépare avant même le clic.
  useEffect(() => {
    if (!onAim) return;
    let timer: number | undefined;
    const aim = (event: Event) => {
      window.clearTimeout(timer);
      const found = linkedScreen(event.target, screenAt);
      if (!found || Date.now() - sentAt.current < SENDING_MS) return;
      if (event.type === "pointerover") timer = window.setTimeout(() => onAim(found), HOVER_MS);
      else onAim(found);
    };
    const events = ["pointerover", "pointerdown", "focusin"] as const;
    for (const name of events) document.addEventListener(name, aim, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const name of events) document.removeEventListener(name, aim);
    };
  }, [onAim, screenAt]);

  // Écrans dont le lien est à l'écran : lus d'avance une fois l'écran affiché, puis un peu plus
  // tard pour une liste arrivée entre-temps (ADR 0415). Les ouvrir est alors immédiat.
  useEffect(() => {
    const read = () => {
      if (Date.now() - sentAt.current >= SENDING_MS) onSight(visibleScreens(screenAt));
    };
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
          <Suspense fallback={loading}>
            {/* Une adresse, un écran : rien ne passe d'une fiche à l'autre (saisie en cours…). */}
            <ScreenGuard key={pathname}>
              <Screen params={found?.params ?? {}} />
            </ScreenGuard>
          </Suspense>
        ) : (
          loading
        ))}
      {/* Page du serveur : cachée tant qu'un écran du navigateur est affiché (elle peut porter ses
          données, rangées dans le cache). */}
      <div className={Screen ? "hidden" : "contents"}>{children}</div>
    </>
  );
}
