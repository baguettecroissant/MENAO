import "server-only";
import { SLUG } from "@/components/app/screens";
import { getCommercialSpace } from "./space";
import type { CommercialRef, LoadedCommercialViews } from "./view-refs";
import { COMMERCIAL_PARAMS, isCommercialViewKind, loadCommercialView } from "./views";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Au plus autant de vues par aller-retour (écran ouvert, liens visibles). */
const MAX_VIEWS = 16;

/** Écrans demandés, reconnus et sans doublon (le corps de la requête vient du navigateur). */
function wantedRefs(refs: unknown): [string, CommercialRef][] {
  if (!Array.isArray(refs)) return [];
  const wanted = new Map<string, CommercialRef>();
  for (const r of refs as unknown[]) {
    if (typeof r !== "object" || r === null) continue;
    const { kind, id } = r as { kind?: unknown; id?: unknown };
    if (typeof kind !== "string" || !isCommercialViewKind(kind)) continue;
    const param = COMMERCIAL_PARAMS[kind];
    const valid =
      param === "id"
        ? typeof id === "string" && UUID.test(id)
        : param === "slug"
          ? typeof id === "string" && SLUG.test(id)
          : id === undefined;
    if (!valid) continue;
    const ref: CommercialRef = typeof id === "string" ? { kind, id } : { kind };
    wanted.set(typeof id === "string" ? `${kind}:${id}` : kind, ref);
  }
  return [...wanted].slice(0, MAX_VIEWS);
}

/**
 * Lecture de vues de l'espace commercial (navigation sans serveur, ADR 0418), en un seul
 * aller-retour. Même accès que les pages : compte commercial (sinon renvoi vers la connexion ou
 * l'accueil de son rôle) ou démo ouverte par son lien.
 */
export async function readCommercialViews(refs: unknown): Promise<LoadedCommercialViews> {
  const wanted = wantedRefs(refs);
  const space = await getCommercialSpace();
  const loaded = await Promise.all(
    wanted.map(async ([key, r]) => [key, await loadCommercialView(space, r.kind, r.id)] as const),
  );
  return Object.fromEntries(loaded);
}
