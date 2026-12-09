import {
  homeWorks,
  logementProgress,
  type HomeWork,
  type ClientLogement,
  type LogementKind,
  type LogementProgress,
} from "@menao/core";
import { clientLogementSchema } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

const COLUMNS =
  "adresse, code_postal, ville_nom, type, etage, ascenseur, surface_m2, pieces, annee_construction, chauffage, statut";

export type Logements = Record<LogementKind, ClientLogement | null>;

/**
 * « Mon logement » (F-237, ADR 0435) : résidence principale et, au besoin, secondaire, lues avec
 * les droits du compte (RLS propriétaire). null en cas d'erreur.
 */
export async function loadLogements(): Promise<Logements | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("client_logements")
    .select(`kind, ${COLUMNS}`)
    .eq("user_id", userId);
  if (error) return null;
  const pick = (kind: LogementKind): ClientLogement | null => {
    const row = (data ?? []).find((l) => l.kind === kind);
    if (!row) return null;
    const { kind: _kind, ...logement } = row;
    return logement;
  };
  return { principale: pick("principale"), secondaire: pick("secondaire") };
}

/**
 * Travaux réalisés (F-269) : chantiers réceptionnés du particulier, avec l'artisan, l'adresse du
 * chantier et les garanties en cours (`homeWorks`), comme sur le site. Liste vide en cas d'erreur.
 */
export async function loadHomeWorks(): Promise<HomeWork[]> {
  const { data, error } = await supabase.rpc("particulier_chantiers");
  return error ? [] : homeWorks(data ?? []);
}

/** Avancement de la résidence principale (carte de l'accueil, ligne de « Mon compte »). */
export async function loadLogementProgress(): Promise<LogementProgress> {
  const logements = await loadLogements();
  return logementProgress(logements?.principale ?? null);
}

export type LogementValues = Partial<
  Record<keyof ClientLogement, string | number | boolean | null>
>;

export type SaveLogementResult =
  | { ok: true }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<keyof ClientLogement, string>> };

/**
 * Enregistrement direct du logement (une ligne par compte et par sorte, `user_id, kind`), après
 * validation par le schéma partagé avec le site. `values` : le logement complet, rubrique modifiée
 * comprise (les autres rubriques sont reprises telles quelles).
 */
export async function saveLogement(
  kind: LogementKind,
  values: LogementValues,
): Promise<SaveLogementResult> {
  const parsed = clientLogementSchema.safeParse({ ...values, kind });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof ClientLogement, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof ClientLogement | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return { ok: false, error: fr.clientSpace.logement.error };
  const { error } = await supabase
    .from("client_logements")
    .upsert({ ...parsed.data, user_id: userId }, { onConflict: "user_id,kind" });
  return error ? { ok: false, error: fr.clientSpace.logement.error } : { ok: true };
}
