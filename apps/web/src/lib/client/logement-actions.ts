"use server";

import { clientHomeSchema } from "@menao/validation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { clientPageSession } from "./session";

const FIELDS = [
  "usage",
  "nom",
  "adresse",
  "code_postal",
  "ville_nom",
  "type",
  "etage",
  "ascenseur",
  "surface_m2",
  "pieces",
  "annee_construction",
  "chauffage",
  "statut",
] as const;

const PATH = "/mon-espace/logement";

/**
 * « Mon logement » et « Mes logements » (F-237, F-477) : ajoute ou modifie un bien du particulier
 * connecté (table `client_logements`, RLS : les siens seulement). L'identifiant revient dans `values`.
 */
export async function saveHome(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(FIELDS.map((f) => [f, text(formData, f) ?? ""]));
  const parsed = clientHomeSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const id = z.uuid().safeParse(text(formData, "id"));
  const { supabase, userId } = await clientPageSession(PATH);
  const table = supabase.from("client_logements");
  const { data, error } = await (
    id.success
      ? table.update(parsed.data).eq("id", id.data).eq("user_id", userId)
      : table.insert({ ...parsed.data, user_id: userId })
  )
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: fr.clientSpace.logement.error, values };
  return { success: fr.clientSpace.logement.saved, values: { id: data.id } };
}

/** Retire un bien ; ses demandes et chantiers restent dans l'espace, sans lien avec lui. */
export async function deleteHome(id: string): Promise<{ ok: boolean }> {
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const { supabase, userId } = await clientPageSession(PATH);
  const { error } = await supabase
    .from("client_logements")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  return { ok: !error };
}
