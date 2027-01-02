"use server";

import { communeName, departementOfInsee } from "@menao/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { callSoftwareBilling } from "@/lib/artisan/software-billing";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/** Logiciel seul (F-515, ADR 0674) : la base vérifie chaque droit. */
export type SoftwareResult = { error?: string; done?: boolean };

const t = fr.pro.software;
const refusal = (status: string) =>
  t.billing.errors[status as keyof typeof t.billing.errors] ?? t.billing.errors.unavailable;

/** Ajoute une option (payée aussitôt) ou l'arrête à la fin du mois payé. */
export async function setSoftwareOption(option: string, on: boolean): Promise<SoftwareResult> {
  const supabase = await createClient();
  const { status } = await callSoftwareBilling(supabase, { action: "option", option, on });
  if (status !== "ok") return { error: refusal(status) };
  // Le menu suit les options.
  revalidatePath("/pro", "layout");
  return { done: true };
}

/** Arrête l'abonnement à la fin du mois payé, ou revient sur cet arrêt. */
export async function renewSoftware(on: boolean): Promise<SoftwareResult> {
  const supabase = await createClient();
  const { status } = await callSoftwareBilling(supabase, { action: on ? "resume" : "stop" });
  if (status !== "ok") return { error: refusal(status) };
  revalidatePath("/pro", "layout");
  return { done: true };
}

/** Carte et factures, sur la page sécurisée de Stripe. */
export async function openSoftwarePortal(): Promise<SoftwareResult> {
  const supabase = await createClient();
  const { status, url } = await callSoftwareBilling(supabase, { action: "portal" });
  if (status !== "ok" || !url) return { error: refusal(status) };
  redirect(url as AnyRoute);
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
