"use server";

import { normalizeFrenchPhone } from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "./space";

/** Conseiller actif (la démo et un conseiller suspendu n'écrivent rien). */
async function activeSpace() {
  const space = await getCommercialSpace();
  return space.active && !space.demo ? space : null;
}

/** Avis sur les conseils du lundi (F-198, ADR 0398). */
export async function giveTipsFeedback(useful: boolean): Promise<{ status: "ok" | "error" }> {
  const space = await activeSpace();
  if (!space) return { status: "error" };
  const { error } = await space.supabase.rpc("commercial_tips_feedback", { p_useful: useful });
  if (error) return { status: "error" };
  revalidatePath("/commercial/resultats");
  return { status: "ok" };
}

/** « Garder ce numéro » : il entre dans le suivi du prospect, avec la page où il a été trouvé. */
export async function keepFoundPhone(
  prospectId: string,
  phone: string,
  source: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const e164 = typeof phone === "string" ? normalizeFrenchPhone(phone) : null;
  if (
    !z.uuid().safeParse(prospectId).success ||
    !e164 ||
    typeof source !== "string" ||
    !source.startsWith("https://") ||
    source.length > 500
  ) {
    return { status: "error", message: fr.errors.generic };
  }
  const space = await activeSpace();
  if (!space) return { status: "error", message: fr.commercialProspects.errors.suspended };
  const { error } = await space.supabase.rpc("commercial_keep_found_phone", {
    p_prospect: prospectId,
    p_phone: e164,
    p_source: source,
  });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "42501"
          ? (fr.commercialCoach.phone.errors.forbidden ?? fr.errors.generic)
          : fr.errors.generic,
    };
  }
  revalidatePath(`/commercial/prospects/${prospectId}`);
  return { status: "ok" };
}
