import type { ComponentType, LazyExoticComponent } from "react";
import { isSigningOut } from "@/lib/auth/signing-out";

/**
 * Navigation sans serveur (ADR 0413 à 0417) : ce que partagent les espaces pro et client. Chaque
 * espace a son registre d'écrans et sa façon de lire les données d'avance ; l'aiguillage
 * (`ScreenSwitch`) est commun.
 */

/** Paramètres lus dans l'adresse : `[id]` de `/pro/chantiers/[id]`. */
export type ScreenProps = { params: Readonly<Record<string, string>> };

/** Écran affiché par le navigateur : adresse, titre d'onglet, code chargé à part. */
export type BaseScreen = {
  /** Adresse ; `[id]` y vaut un identifiant (ADR 0415). */
  path: string;
  title: string;
  Screen: LazyExoticComponent<ComponentType<ScreenProps>>;
  /** Code de l'écran, chargé d'avance. */
  load: () => Promise<unknown>;
};

/** Écran trouvé pour une adresse, avec ses paramètres. */
export type FoundScreen<S extends BaseScreen> = { screen: S; params: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Nom court dans une adresse (`/commercial/guide/[slug]`) : minuscules, chiffres, tirets. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Paramètres de l'adresse si elle correspond au modèle de l'écran, sinon null. `[id]` vaut un
 * identifiant, `[slug]` un nom court ; les adresses fixes passent avant (`guide/entrainement`).
 */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const want = pattern.split("/");
  const got = pathname.split("/");
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of want.entries()) {
    const value = got[i] ?? "";
    if (part === "[id]") {
      if (!UUID.test(value)) return null;
      params.id = value;
    } else if (part === "[slug]") {
      if (!SLUG.test(value)) return null;
      params.slug = value;
    } else if (part !== value) {
      return null;
    }
  }
  return params;
}

/** Rappel quand le navigateur est disponible ; renvoie de quoi l'annuler. */
export function whenIdle(run: () => void, delay = 0) {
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

/** Une vue ou une fiche lue il y a moins de 30 s n'est pas relue d'avance. */
export const FRESH_MS = 30_000;

/** Écrans lus d'avance en même temps, au plus (ceux de l'artisan font plusieurs lectures chacun). */
const AT_ONCE = 3;

/**
 * Lectures d'avance l'une après l'autre, quelques-unes à la fois (F-506) : lancées toutes ensemble,
 * une vingtaine de lectures se ralentissaient entre elles, et l'écran ouvert avec. Une lecture en
 * échec n'arrête pas les suivantes. Renvoie de quoi arrêter la file.
 */
export function readInTurn(
  reads: readonly (() => Promise<unknown>)[],
  atOnce = AT_ONCE,
): () => void {
  const waiting = [...reads];
  let stopped = false;
  const next = async (): Promise<void> => {
    for (let read = waiting.shift(); read; read = waiting.shift()) {
      if (stopped || isSigningOut()) return;
      await read().catch(() => undefined);
    }
  };
  for (let i = 0; i < atOnce; i++) void next();
  return () => {
    stopped = true;
  };
}

/** Écrans dont le lien est visible (le menu) d'abord, puis les autres, dans l'ordre du registre. */
export const inSightFirst = <S extends BaseScreen>(
  screens: readonly S[],
  visible: readonly string[],
): S[] => {
  const rank = (s: S) => {
    const at = visible.indexOf(s.path);
    return at === -1 ? visible.length : at;
  };
  return [...screens].sort((a, b) => rank(a) - rank(b));
};
