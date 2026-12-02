import "server-only";
import { roleFromAppMetadata } from "@menao/core";
import { createClient } from "@/lib/supabase/server";
import { TEAM_ROLES, type TeamRole } from "./guard";
import { adminRefKey, type AdminRef, type LoadedAdminViews } from "./view-refs";
import { loadAdminView } from "./views";
import { canOpen } from "./views/access";
import { adminViewSpec, isAdminViewKind, parseSearch, pickSearch } from "./views/specs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Au plus autant de vues par aller-retour (écran ouvert, liens visibles). */
const MAX_VIEWS = 16;

/**
 * Écrans demandés, reconnus, ouverts au rôle et sans doublon (le corps de la requête vient du
 * navigateur). Les paramètres d'adresse doivent être ceux de la vue, sous leur forme unique.
 */
function wantedRefs(refs: unknown, role: TeamRole): AdminRef[] {
  if (!Array.isArray(refs)) return [];
  const wanted = new Map<string, AdminRef>();
  for (const r of refs as unknown[]) {
    if (typeof r !== "object" || r === null) continue;
    const { kind, id, search } = r as { kind?: unknown; id?: unknown; search?: unknown };
    if (typeof kind !== "string" || !isAdminViewKind(kind)) continue;
    const spec = adminViewSpec(kind);
    if (!canOpen(spec.access, role)) continue;
    const validId =
      spec.param === "id" ? typeof id === "string" && UUID.test(id) : id === undefined;
    if (!validId) continue;
    if (search !== undefined && typeof search !== "string") continue;
    const given = search ?? "";
    if (pickSearch(spec.search, new URLSearchParams(given)) !== given) continue;
    const ref: AdminRef = { kind };
    if (typeof id === "string") ref.id = id;
    if (given) ref.search = given;
    wanted.set(adminRefKey(ref), ref);
  }
  return [...wanted.values()].slice(0, MAX_VIEWS);
}

/**
 * Lecture de vues de l'administration (navigation sans serveur, ADR 0419), en un seul aller-retour.
 * Même accès que les pages : membre de l'équipe avec la double authentification (`null` sinon),
 * chaque vue réservée à ses rôles ; la base applique ses propres règles.
 */
export async function readAdminViews(refs: unknown): Promise<LoadedAdminViews | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const role = roleFromAppMetadata(data.claims.app_metadata);
  if (!(TEAM_ROLES as readonly string[]).includes(role)) return null;
  if ((data.claims as { aal?: string }).aal !== "aal2") return null;
  const space = { supabase, userId: data.claims.sub, role: role as TeamRole };
  const wanted = wantedRefs(refs, space.role);
  const loaded = await Promise.all(
    wanted.map(
      async (ref) =>
        [
          adminRefKey(ref),
          await loadAdminView(space, ref.kind, {
            id: ref.id,
            search: parseSearch(ref.search ?? ""),
          }),
        ] as const,
    ),
  );
  return Object.fromEntries(loaded);
}
