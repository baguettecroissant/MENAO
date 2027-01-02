import "server-only";
import {
  CHARTER_VERSION,
  ENGAGEMENT_VERSION,
  homePathForRole,
  roleFromAppMetadata,
} from "@menao/core";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { onboardingState } from "./onboarding-state";
import { readSignupDemo } from "./signup-demo";
import { signupDemoContext } from "./signup-demo-context";
import { teamContext } from "./space";

/**
 * Données de l'onboarding de l'artisan connecté (mises en cache pour la durée de la requête,
 * partagées entre le layout et la page). Redirige si l'utilisateur n'est pas artisan. Dossier de
 * l'entreprise, réservé au patron : un membre de son équipe (ADR 0240) n'y accède qu'en lecture,
 * depuis « Mon profil » (`allowMembers`). Un commercial ou l'équipe n'y voit que l'inscription de
 * démonstration, sans aucune donnée réelle (`demo`, ADR 0522).
 */
export const getOnboardingContext = cache(async (allowMembers: boolean = false) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/connexion?next=/pro/onboarding");

  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role !== "artisan" && role !== "artisan_en_attente") {
    // Inscription de démonstration (ADR 0522) : commerciaux et équipe, jamais un artisan.
    const demo = await readSignupDemo(role);
    if (demo) return signupDemoContext(supabase, demo);
    redirect(homePathForRole(role) as AnyRoute);
  }

  const team = await teamContext();
  if (team && team.position !== "patron" && (!allowMembers || !team.artisanId)) {
    redirect(team.artisanId ? "/pro/tableau-de-bord" : "/pro/acces-suspendu");
  }
  const { data: artisan, error } = team?.artisanId
    ? await supabase.from("artisans").select("*").eq("id", team.artisanId).single()
    : { data: null, error: true };
  if (error || !artisan) throw new Error("Fiche artisan introuvable");
  // Logiciel seul (F-515) : ses réglages sont ceux d'un artisan en service. Dès qu'il demande des
  // chantiers, son dossier se finit comme celui de tout le monde.
  if (artisan.logiciel) {
    const { data: access } = await supabase
      .from("software_access")
      .select("jobs_requested_at")
      .eq("artisan_id", artisan.id)
      .maybeSingle();
    if (!access?.jobs_requested_at) artisan.status = "valide";
  }

  const [
    trades,
    workTypes,
    zones,
    territories,
    certifications,
    documents,
    photos,
    profile,
    subscriptionRow,
    charterRow,
  ] = await Promise.all([
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisan.id),
    supabase.from("artisan_work_types").select("work_type_code").eq("artisan_id", artisan.id),
    supabase
      .from("artisan_zones")
      .select("code_insee, nom")
      .eq("artisan_id", artisan.id)
      .order("nom"),
    supabase
      .from("artisan_territories")
      .select("departement_code, region_code")
      .eq("artisan_id", artisan.id),
    supabase
      .from("certifications")
      .select("id, type, numero, date_fin, verified_at")
      .eq("artisan_id", artisan.id)
      .order("date_fin"),
    supabase
      .from("artisan_documents")
      .select(
        "id, type, source, storage_path, mime_type, piece, verso_path, verso_mime_type, partage_stripe, status, date_emission, date_fin, numero, assureur, couverture, refusal_reason",
      )
      .eq("artisan_id", artisan.id),
    supabase
      .from("artisan_photos")
      .select("id, storage_path")
      .eq("artisan_id", artisan.id)
      .order("sort_order"),
    supabase.from("profiles").select("avatar_path").eq("user_id", auth.claims.sub).single(),
    supabase
      .from("subscriptions")
      .select(
        "plan_code, status, periodicite, trial_end, current_period_end, cancel_at_period_end, past_due_since, cancel_at, engagement_version, essai_demarre_le, arret_effet_le",
      )
      .eq("artisan_id", artisan.id)
      .maybeSingle(),
    // Charte qualité et engagement de l'artisan signés dans leur version en vigueur (ADR 0104, 0117).
    supabase
      .from("artisan_charter_acceptances")
      .select("version, signer_name, company, siret, accepted_at")
      .eq("artisan_id", artisan.id)
      .eq("version", CHARTER_VERSION)
      .eq("engagement_version", ENGAGEMENT_VERSION)
      .maybeSingle(),
  ]);
  return onboardingState({
    supabase,
    userId: auth.claims.sub,
    artisan,
    avatarPath: profile.data?.avatar_path ?? null,
    subscription: subscriptionRow.data,
    charter: charterRow.data,
    documents: documents.data ?? [],
    photos: photos.data ?? [],
    tradeCodes: (trades.data ?? []).map((t) => t.trade_code),
    workTypeCodes: (workTypes.data ?? []).map((w) => w.work_type_code),
    zones: zones.data ?? [],
    territoryCodes: (territories.data ?? []).flatMap(
      (t) => t.departement_code ?? t.region_code ?? [],
    ),
    certifications: certifications.data ?? [],
  });
});

export type OnboardingContext = Awaited<ReturnType<typeof getOnboardingContext>>;
