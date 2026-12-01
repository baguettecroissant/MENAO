import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ClientRef, LoadedClientViews } from "./view-refs";
import { CLIENT_FICHES, CLIENT_MENU_VIEWS, loadClientView, type ClientViewKind } from "./views";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Au plus autant de vues par aller-retour (écran ouvert, liens visibles). */
const MAX_VIEWS = 16;

/** Écrans demandés, reconnus et sans doublon (le corps de la requête vient du navigateur). */
function wantedRefs(refs: unknown): [string, ClientRef][] {
  if (!Array.isArray(refs)) return [];
  const wanted = new Map<string, ClientRef>();
  for (const r of refs as unknown[]) {
    if (typeof r !== "object" || r === null) continue;
    const { kind, id } = r as { kind?: unknown; id?: unknown };
    if (typeof kind !== "string") continue;
    const k = kind as ClientViewKind;
    const valid = CLIENT_FICHES.has(k)
      ? typeof id === "string" && UUID.test(id)
      : CLIENT_MENU_VIEWS.has(k) && id === undefined;
    if (!valid) continue;
    const ref: ClientRef = typeof id === "string" ? { kind: k, id } : { kind: k };
    wanted.set(typeof id === "string" ? `${k}:${id}` : k, ref);
  }
  return [...wanted].slice(0, MAX_VIEWS);
}

/**
 * Lecture de vues de l'espace client (navigation sans serveur, ADR 0417), en un seul aller-retour :
 * celle qu'on ouvre, celles du menu ou celles dont le lien est à l'écran. Session du particulier
 * exigée, comme pour les pages (`null` sinon) ; la base ne renvoie que ses propres données.
 */
export async function readClientViews(refs: unknown): Promise<LoadedClientViews | null> {
  const wanted = wantedRefs(refs);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || data.claims.is_anonymous) return null;
  if (wanted.length === 0) return {};
  const session = { supabase, userId: data.claims.sub };
  const loaded = await Promise.all(
    wanted.map(async ([key, r]) => [key, await loadClientView(session, r.kind, r.id)] as const),
  );
  return Object.fromEntries(loaded);
}
