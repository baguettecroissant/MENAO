import type { ComponentType, LazyExoticComponent } from "react";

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
