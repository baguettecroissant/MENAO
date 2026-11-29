"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "./space";

/** Conseiller actif (la démo et un conseiller suspendu n'écrivent rien). */
async function activeSpace() {
  const space = await getCommercialSpace();
  return space.active && !space.demo ? space : null;
}

type Result = { status: "ok" } | { status: "error"; message: string };

/** « Je m'en occupe » : le contact chaud est à lui (F-199, ADR 0399). */
export async function claimHotContact(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) {
    return { status: "error", message: fr.commercialTeam.hot.errors.generic };
  }
  const space = await activeSpace();
  if (!space) return { status: "error", message: fr.commercialProspects.errors.suspended };
  const { error } = await space.supabase.rpc("commercial_claim_hot_contact", { p_id: id });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "22023" || error.code === "P0002"
          ? error.message
          : fr.commercialTeam.hot.errors.generic,
    };
  }
  revalidatePath("/commercial/contacts-chauds");
  return { status: "ok" };
}

/** « Le rendre à l'équipe ». */
export async function releaseHotContact(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) {
    return { status: "error", message: fr.commercialTeam.hot.errors.generic };
  }
  const space = await activeSpace();
  if (!space) return { status: "error", message: fr.commercialProspects.errors.suspended };
  const { error } = await space.supabase.rpc("commercial_release_hot_contact", { p_id: id });
  if (error) return { status: "error", message: fr.commercialTeam.hot.errors.generic };
  revalidatePath("/commercial/contacts-chauds");
  return { status: "ok" };
}

/** Annonce lue : elle quitte « Aujourd'hui ». */
export async function readAnnouncement(id: string): Promise<void> {
  if (!z.uuid().safeParse(id).success) return;
  const space = await activeSpace();
  if (!space) return;
  await space.supabase.rpc("commercial_read_announcement", { p_id: id });
  revalidatePath("/commercial/journee");
  revalidatePath("/commercial/annonces");
}
