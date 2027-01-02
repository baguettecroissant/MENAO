"use server";

import {
  ARTISAN_SIGNUP_FINALIZE_PATH,
  ARTISAN_LEGAL_VERSIONS,
  ARTISAN_SIGNUP_REQUIRED_DOCUMENTS,
  ARTISAN_WELCOME_PATH,
  SOFTWARE_OPENING_PATH,
  isOAuthProvider,
  normalizePartnerCode,
} from "@menao/core";
import {
  artisanAccountSchema,
  artisanOAuthAccountSchema,
  artisanSignupMetadata,
  artisanSignupProfileSchema,
  emailCodeSchema,
  passwordSchema,
} from "@menao/validation";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";
import { confirmUrlFor } from "./confirm-url";
import { authErrorMessage } from "./errors";
import { redirectToProvider } from "./oauth";

const t = fr.pro.signUp;

export type ArtisanSignupState = {
  error?: string;
  /** Erreurs par champ du compte (étape « compte »). */
  fieldErrors?: Record<string, string[] | undefined>;
  /** Le parcours (métiers, entreprise, zone) est à reprendre : brouillon incomplet ou altéré. */
  profileInvalid?: boolean;
  /** Compte créé : code envoyé à cette adresse. */
  codeSentTo?: string;
};

const legalVersions = () =>
  Object.fromEntries(
    ARTISAN_SIGNUP_REQUIRED_DOCUMENTS.map((doc) => [doc, ARTISAN_LEGAL_VERSIONS[doc]]),
  );

/**
 * Création du compte par e-mail, avec les choix du parcours (ADR 0110). « account_type » n'est
 * qu'une intention : la base n'en déduit que artisan_en_attente (ADR 0006). Supabase envoie
 * l'e-mail de confirmation, qui porte un code à 6 chiffres et un lien.
 */
/**
 * Entreprise déjà inscrite (ADR 0175) : oui si ce SIRET a déjà un compte MENAO. Demandé dès
 * l'étape « entreprise », et vérifié de nouveau avant de créer le compte.
 */
export async function isSiretRegistered(siret: string): Promise<boolean> {
  if (!/^\d{14}$/.test(siret)) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("siret_registered", { p_siret: siret });
  return data === true;
}

export async function signUpArtisan(input: {
  profile: unknown;
  account: unknown;
  /** Lien partenaire suivi (F-59), revérifié par la base. */
  partnerCode?: unknown;
  /** Mot de passe du premier envoi de ce parcours, s'il y en a eu un. */
  previousPassword?: unknown;
  offer?: unknown;
}): Promise<ArtisanSignupState> {
  const profile = artisanSignupProfileSchema.safeParse(input.profile);
  if (!profile.success) return { profileInvalid: true, error: fr.errors.generic };
  const account = artisanAccountSchema.safeParse(input.account);
  if (!account.success) return { fieldErrors: z.flattenError(account.error).fieldErrors };

  const a = account.data;
  if (await isSiretRegistered(profile.data.siret)) return { error: t.company.taken.error };
  const supabase = await createClient();
  // Même adresse, saisie corrigée : Supabase garderait la première, jamais confirmée. Elle s'efface,
  // la dernière compte (ADR 0529). Le mot de passe déjà tapé prouve que c'est la même personne.
  const previous = passwordSchema.safeParse(input.previousPassword);
  await supabase.rpc("restart_signup", {
    p_email: a.email,
    p_password: previous.success ? previous.data : a.password,
  });
  const { error } = await supabase.auth.signUp({
    email: a.email,
    password: a.password,
    options: {
      emailRedirectTo: confirmUrlFor(arrivalPath(input.offer)),
      data: {
        account_type: "artisan",
        first_name: a.firstName,
        last_name: a.lastName,
        phone: a.phone ?? null,
        siret: profile.data.siret,
        marketing_opt_in: a.marketingOptIn,
        legal: legalVersions(),
        signup: artisanSignupMetadata(profile.data, normalizePartnerCode(input.partnerCode)),
      },
    },
  });
  if (error) return { error: authErrorMessage(error) };
  return { codeSentTo: a.email };
}

/**
 * Vérifie le SIRET auprès de l'INSEE dès la création du compte (sirene-check, ADR 0006), avec la
 * session qui vient d'être ouverte. Un échec n'empêche rien : l'étape « Entreprise » le signale.
 */
async function checkSiret(supabase: Awaited<ReturnType<typeof createClient>>) {
  await supabase.functions.invoke("sirene-check", { method: "POST" }).catch(() => null);
}

/** Après la création du compte : la suite du dossier, ou l'espace du logiciel seul (F-515). */
const arrivalPath = (offer: unknown) =>
  offer === "logiciel" ? SOFTWARE_OPENING_PATH : ARTISAN_WELCOME_PATH;

/** Logiciel seul : l'espace s'ouvre aussitôt ; ce qui l'empêche est dit sur la page d'arrivée. */
async function arrive(supabase: Awaited<ReturnType<typeof createClient>>, offer: unknown) {
  if (offer === "logiciel") {
    const { error } = await supabase.rpc("open_software_space");
    if (!error) await supabase.auth.refreshSession();
  }
  return redirect(arrivalPath(offer) as Route);
}

/**
 * Qui reçoit le code choisit le mot de passe (ADR 0529) : celui tapé dans ce parcours l'emporte,
 * même si une inscription avait déjà été commencée avec cette adresse, par l'artisan ou par
 * quelqu'un d'autre. Le plus souvent c'est déjà le même : Supabase le refuse, rien ne change.
 */
async function keepTypedPassword(
  supabase: Awaited<ReturnType<typeof createClient>>,
  typed: unknown,
) {
  const password = passwordSchema.safeParse(typed);
  if (password.success) {
    await supabase.auth.updateUser({ password: password.data }).catch(() => null);
  }
}

/** Code reçu par e-mail : confirme l'adresse et ouvre la session, sans quitter le parcours. */
export async function verifyArtisanEmailCode(input: {
  email: string;
  code: string;
  password?: unknown;
  offer?: unknown;
}): Promise<ArtisanSignupState> {
  const parsed = emailCodeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.code.invalid };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.code,
    type: "email",
  });
  if (error) return { error: t.code.invalid };
  await Promise.all([checkSiret(supabase), keepTypedPassword(supabase, input.password)]);
  return arrive(supabase, input.offer);
}

export async function resendArtisanEmailCode(
  email: string,
  offer?: unknown,
): Promise<ArtisanSignupState> {
  const parsed = emailCodeSchema.shape.email.safeParse(email);
  if (!parsed.success) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data,
    options: { emailRedirectTo: confirmUrlFor(arrivalPath(offer)) },
  });
  // Même réponse que le compte existe ou non (pas d'énumération), sauf trop de demandes.
  if (error?.code === "over_email_send_rate_limit") return { error: authErrorMessage(error) };
  return { codeSentTo: parsed.data };
}

/**
 * Google ou Apple depuis l'inscription artisan : retour sur la finalisation artisan. Le code d'un
 * lien partenaire (F-59) suit l'adresse de retour ; rien d'autre n'est repris de « next ».
 */
export async function continueAsArtisanWithProvider(formData: FormData): Promise<void> {
  const provider = formData.get("provider");
  if (!isOAuthProvider(provider)) redirect("/connexion?erreur=oauth");
  const next = formData.get("next");
  const partnerCode =
    typeof next === "string"
      ? normalizePartnerCode(new URL(next, "http://x").searchParams.get("p"))
      : null;
  await redirectToProvider(
    provider,
    partnerCode ? `${ARTISAN_SIGNUP_FINALIZE_PATH}?p=${partnerCode}` : ARTISAN_SIGNUP_FINALIZE_PATH,
  );
}

/**
 * Compte Google ou Apple à finaliser (ADR 0108) transformé en compte artisan en attente, avec les
 * choix du parcours gardés dans le navigateur pendant la connexion. Le jeton est ensuite rafraîchi
 * pour porter le nouveau rôle.
 */
export async function completeArtisanOAuthSignup(input: {
  profile: unknown;
  account: unknown;
  partnerCode?: unknown;
  offer?: unknown;
}): Promise<ArtisanSignupState> {
  const profile = artisanSignupProfileSchema.safeParse(input.profile);
  if (!profile.success) return { profileInvalid: true, error: fr.errors.generic };
  const account = artisanOAuthAccountSchema.safeParse(input.account);
  if (!account.success) return { fieldErrors: z.flattenError(account.error).fieldErrors };

  const a = account.data;
  if (await isSiretRegistered(profile.data.siret)) return { error: t.company.taken.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_artisan_oauth_signup", {
    p_first_name: a.firstName,
    p_last_name: a.lastName,
    p_phone: a.phone ?? "",
    p_marketing_opt_in: a.marketingOptIn,
    p_legal: legalVersions(),
    p_siret: profile.data.siret,
    p_signup: artisanSignupMetadata(profile.data, normalizePartnerCode(input.partnerCode)),
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  await supabase.auth.refreshSession();
  await checkSiret(supabase);
  return arrive(supabase, input.offer);
}
