"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  CLIENT_FICHES,
  CLIENT_MENU_VIEWS,
  loadClientView,
  type ClientViewKind,
  type ClientViews,
} from "./views";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Au plus autant de vues par aller-retour (écran ouvert, liens visibles). */
const MAX_VIEWS = 16;

/** Écran de l'espace client à lire ; `id` pour une fiche. */
export type ClientRef = { kind: ClientViewKind; id?: string };

/** Vues lues, rangées par `kind` ou `kind:id`. */
export type LoadedClientViews = Partial<Record<string, ClientViews[ClientViewKind]>>;

/**
 * Lecture de vues de l'espace client (navigation sans serveur, ADR 0417), en un seul aller-retour :
 * celle qu'on ouvre, celles du menu ou celles dont le lien est à l'écran. Session du particulier
 * exigée, comme pour les pages ; la base ne renvoie que ses propres données.
 */
export async function refreshClientViews(refs: readonly ClientRef[]): Promise<LoadedClientViews> {
  const wanted = [
    ...new Map(
      refs
        .filter((r) =>
          CLIENT_FICHES.has(r.kind)
            ? typeof r.id === "string" && UUID.test(r.id)
            : CLIENT_MENU_VIEWS.has(r.kind) && r.id === undefined,
        )
        .map((r) => [r.id ? `${r.kind}:${r.id}` : r.kind, r] as const),
    ),
  ].slice(0, MAX_VIEWS);
  if (wanted.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || data.claims.is_anonymous) redirect("/connexion?next=/mon-espace");
  const session = { supabase, userId: data.claims.sub };
  const loaded = await Promise.all(
    wanted.map(async ([key, r]) => [key, await loadClientView(session, r.kind, r.id)] as const),
  );
  return Object.fromEntries(loaded);
}
