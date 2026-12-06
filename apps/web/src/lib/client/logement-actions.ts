"use server";

import { clientLogementSchema } from "@menao/validation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { clientPageSession } from "./session";

const FIELDS = [
  "kind",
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

/**
 * « Mon logement » (F-237, ADR 0435) : enregistre la résidence principale ou secondaire du
 * particulier connecté (table `client_logements`, RLS : la sienne seulement).
 */
export async function saveLogement(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(FIELDS.map((f) => [f, text(formData, f) ?? ""]));
  const parsed = clientLogementSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { supabase, userId } = await clientPageSession("/mon-espace/logement");
  const { error } = await supabase
    .from("client_logements")
    .upsert({ ...parsed.data, user_id: userId }, { onConflict: "user_id,kind" });
  if (error) return { error: fr.clientSpace.logement.error, values };
  return { success: fr.clientSpace.logement.saved };
}
