"use server";

import { SOFTWARE_OPENING_PATH, communeName, departementOfInsee } from "@menao/core";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";

/** Logiciel seul (F-515, ADR 0674) : la base vérifie chaque droit. */
export type SoftwareResult = { error?: string; done?: boolean };

/** Ouvre l'espace d'un compte déjà créé ; le SIRET est d'abord revérifié auprès de l'INSEE. */
export async function openSoftwareSpace(): Promise<SoftwareResult> {
  const t = fr.pro.software.opening;
  const supabase = await createClient();
  await supabase.functions.invoke("sirene-check", { method: "POST" }).catch(() => null);
  const { error } = await supabase.rpc("open_software_space");
  if (error) {
    return { error: t.errors[error.message as keyof typeof t.errors] ?? t.errors.other };
  }
  // Le jeton porte maintenant le rôle « artisan ».
  await supabase.auth.refreshSession();
  redirect(SOFTWARE_OPENING_PATH as Route);
}

export async function setSoftwareOption(option: string, on: boolean): Promise<SoftwareResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_software_option", { p_option: option, p_on: on });
  if (error) return { error: fr.errors.generic };
  // Le menu suit les options.
  revalidatePath("/pro", "layout");
  return { done: true };
}

/** Recevoir des chantiers : le dossier s'ouvre, les outils ne se ferment pas. */
export async function requestSoftwareJobs(on: boolean): Promise<SoftwareResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_software_jobs", { p_on: on });
  if (error) return { error: fr.errors.generic };
  revalidatePath("/pro", "layout");
  if (on) redirect("/pro/onboarding");
  return { done: true };
}

/** « Me prévenir », avec l'adresse e-mail du compte et la commune du siège. */
export async function alertMyArea(): Promise<SoftwareResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: artisan } = user
    ? await supabase
        .from("artisans")
        .select("adresse_code_insee, adresse_commune")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };
  const departement = departementOfInsee(artisan?.adresse_code_insee ?? "");
  if (!user?.email || !departement || !artisan?.adresse_commune) {
    return { error: fr.errors.generic };
  }
  const { error } = await supabase.rpc("subscribe_area_alert", {
    p_email: user.email,
    p_departement: departement,
    p_commune: communeName(artisan.adresse_commune),
  });
  return error ? { error: fr.errors.generic } : { done: true };
}
