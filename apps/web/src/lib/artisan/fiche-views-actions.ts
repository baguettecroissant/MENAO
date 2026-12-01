"use server";

import { teamCan, type TeamPermission } from "@menao/core";
import { loadFiche, type FicheKind, type FicheViews } from "./fiche-views";
import { requireProSpace } from "./space";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Droit demandé par la page de chaque fiche (`requireTeamPermission`). */
const PERMISSIONS: Record<FicheKind, TeamPermission | null> = {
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

/** Fiches lues, rangées par `kind:id`. */
export type LoadedFiches = Partial<Record<string, FicheViews[FicheKind]>>;

/**
 * Lecture de fiches à identifiant (navigation sans serveur, ADR 0415), en un seul aller-retour :
 * celle qu'on ouvre, ou celles dont le lien est à l'écran (lues d'avance). Une demande devenue
 * chantier apporte aussi la fiche de ce chantier, qui s'affichera à sa place.
 */
export async function refreshFiches(refs: readonly FicheRef[]): Promise<LoadedFiches> {
  const wanted = [
    ...new Map(
      refs
        .filter((r) => Object.hasOwn(PERMISSIONS, r.kind) && UUID.test(r.id))
        .map((r) => [`${r.kind}:${r.id}`, r] as const),
    ).values(),
  ].slice(0, MAX_FICHES);
  if (wanted.length === 0) return {};
  const { supabase, teamPosition, artisanId } = await requireProSpace();
  const allowed = (kind: FicheKind) => {
    const permission = PERMISSIONS[kind];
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
