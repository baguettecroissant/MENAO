import "server-only";
import { teamCan, type TeamPermission } from "@menao/core";
import { loadCompanyView } from "./company-view";
import { loadFiche, type FicheKind, type FicheViews } from "./fiche-views";
import { loadLibraryPageView } from "./library-page-view";
import {
  loadAgendaFrame,
  loadGradeView,
  loadReviewsView,
  loadSecretaryView,
  loadStorefrontProfileView,
} from "./menu-views";
import { loadShareView } from "./share-view";
import { requireProSpace } from "./space";
import {
  loadAccountantView,
  loadAvailabilityView,
  loadTeamView,
  loadTendersView,
} from "./space-views";

/**
 * Lecture des vues de l'espace pro pour les écrans du navigateur (navigation sans serveur, ADR 0414 à
 * 0416 ; par une route depuis F-506). Chaque vue vérifie les droits comme sa page (compte, RLS, place
 * dans l'équipe).
 */

/** Vues du menu, avec le droit que chacune demande. */
const VIEW_PERMISSIONS = {
  agenda: null,
  secretaire: "secretary",
  fiche: "storefront",
  avis: "storefront",
  grade: "storefront",
  partager: "storefront",
  bibliotheque: "money",
  entreprise: null,
  // Lot C (ADR 0416) : lues quand leur lien est à l'écran.
  equipe: "team",
  comptable: "accounting",
  disponibilites: "agenda",
  "appels-offres": "requests",
} as const satisfies Record<string, TeamPermission | null>;

export type MenuViewName = keyof typeof VIEW_PERMISSIONS;

const LOADERS = {
  agenda: loadAgendaFrame,
  secretaire: loadSecretaryView,
  fiche: loadStorefrontProfileView,
  avis: loadReviewsView,
  grade: loadGradeView,
  partager: loadShareView,
  bibliotheque: async () => {
    const { supabase, artisanId } = await requireProSpace();
    return loadLibraryPageView(supabase, artisanId);
  },
  entreprise: loadCompanyView,
  equipe: loadTeamView,
  comptable: loadAccountantView,
  disponibilites: loadAvailabilityView,
  "appels-offres": loadTendersView,
} satisfies Record<MenuViewName, () => Promise<unknown>>;

/** Vues lues, par nom (absentes si refusées à la place dans l'équipe). */
export type MenuViews = Partial<{
  [Name in MenuViewName]: Awaited<ReturnType<(typeof LOADERS)[Name]>>;
}>;

/** Vues du menu (ADR 0414). Celles que refuse la place dans l'équipe ne sont pas lues. */
async function readMenuViews(names: readonly unknown[]): Promise<MenuViews> {
  const { teamPosition } = await requireProSpace();
  const wanted = [...new Set(names)].filter((name): name is MenuViewName => {
    if (typeof name !== "string" || !Object.hasOwn(VIEW_PERMISSIONS, name)) return false;
    const permission = VIEW_PERMISSIONS[name as MenuViewName];
    return permission === null || teamCan(teamPosition, permission);
  });
  const loaded = await Promise.all(
    wanted.map(async (name) => [name, await LOADERS[name]()] as const),
  );
  return Object.fromEntries(loaded) as MenuViews;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Droit demandé par la page de chaque fiche (`requireTeamPermission`). */
const FICHE_PERMISSIONS: Record<FicheKind, TeamPermission | null> = {
  chantier: null,
  demande: "requests",
  conversation: null,
  depense: "money",
  "devis-editeur": "money",
  "devis-apercu": "money",
  "devis-envoi": "money",
  signalement: null,
};

/** Au plus autant de fiches par aller-retour (liens visibles à l'écran). */
const MAX_FICHES = 12;

export type FicheRef = { kind: FicheKind; id: string };

const isFicheRef = (ref: unknown): ref is FicheRef =>
  typeof ref === "object" &&
  ref !== null &&
  "kind" in ref &&
  "id" in ref &&
  typeof ref.kind === "string" &&
  typeof ref.id === "string" &&
  Object.hasOwn(FICHE_PERMISSIONS, ref.kind) &&
  UUID.test(ref.id);

/** Fiches lues, rangées par `kind:id`. */
export type LoadedFiches = Partial<Record<string, FicheViews[FicheKind]>>;

/**
 * Lecture de fiches à identifiant (navigation sans serveur, ADR 0415), en un seul aller-retour :
 * celle qu'on ouvre, ou celles dont le lien est à l'écran (lues d'avance). Une demande devenue
 * chantier apporte aussi la fiche de ce chantier, qui s'affichera à sa place.
 */
async function readFiches(refs: readonly unknown[]): Promise<LoadedFiches> {
  const wanted = [
    ...new Map(refs.filter(isFicheRef).map((r) => [`${r.kind}:${r.id}`, r] as const)).values(),
  ].slice(0, MAX_FICHES);
  if (wanted.length === 0) return {};
  const { supabase, teamPosition, artisanId } = await requireProSpace();
  const allowed = (kind: FicheKind) => {
    const permission = FICHE_PERMISSIONS[kind];
    return !permission || teamCan(teamPosition, permission);
  };
  const loaded: LoadedFiches = {};
  const load = async (kind: FicheKind, id: string) => {
    const key = `${kind}:${id}`;
    if (key in loaded) return;
    loaded[key] = allowed(kind)
      ? await loadFiche(supabase, { teamPosition, artisanId }, kind, id)
      : { kind: "absent" };
  };
  await Promise.all(wanted.map((r) => load(r.kind, r.id)));
  const replaced = wanted.flatMap((r) => {
    const view = loaded[`${r.kind}:${r.id}`];
    return r.kind === "demande" && view?.kind === "chantier" && "chantierId" in view
      ? [view.chantierId]
      : [];
  });
  await Promise.all(replaced.map((id) => load("chantier", id)));
  return loaded;
}

/** Vues et fiches demandées par le navigateur ; ce qui est inconnu ou mal formé est ignoré. */
export async function readProViews(body: { views?: unknown; fiches?: unknown } | null) {
  const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
  const [views, fiches] = await Promise.all([
    readMenuViews(list(body?.views)),
    readFiches(list(body?.fiches)),
  ]);
  return { views, fiches };
}
