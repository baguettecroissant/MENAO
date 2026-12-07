import { authErrorKind, LEGAL_DOCUMENT_VERSIONS, SIGNUP_REQUIRED_DOCUMENTS } from "@menao/core";
import type { QuickSignUp, SignIn, SignUp } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { unregisterDevice } from "./push";
import { supabase } from "./supabase";

/**
 * Inscription d'un particulier, comme sur le site : mêmes métadonnées, lues par le trigger
 * app.after_auth_user_insert (profil, acceptation des documents légaux). Jamais de rôle ici : il
 * vit dans app_metadata, fixé côté base. Renvoie le message d'erreur, ou null.
 */
export async function signUpParticulier(
  // Inscription allégée (F-244) : sans nom ni téléphone, demandés à la première demande de devis.
  input: QuickSignUp & Partial<Pick<SignUp, "lastName" | "phone">>,
  emailRedirectTo: string,
): Promise<string | null> {
  const { error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo,
      data: {
        first_name: input.firstName,
        last_name: input.lastName ?? null,
        phone: input.phone ?? null,
        marketing_opt_in: input.marketingOptIn,
        legal: Object.fromEntries(
          SIGNUP_REQUIRED_DOCUMENTS.map((doc) => [doc, LEGAL_DOCUMENT_VERSIONS[doc]]),
        ),
      },
    },
  });
  return error ? fr.errors[authErrorKind(error.code)] : null;
}

/**
 * Connexion sans mot de passe (F-244) : code à 6 chiffres envoyé par e-mail, pour un compte qui
 * existe déjà (jamais de création ici). Même réponse que le compte existe ou non. Renvoie le
 * message d'erreur à afficher (limite d'envoi atteinte), ou null.
 */
export async function sendSignInCode(email: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (
    error &&
    (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")
  )
    return fr.errors[authErrorKind(error.code)];
  return null;
}

/** Code reçu par e-mail : ouvre la session. Renvoie le message d'erreur, ou null. */
export async function verifySignInCode(email: string, code: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  return error ? fr.auth.codeInvalid : null;
}

/** Connexion par e-mail et mot de passe. Renvoie le message d'erreur, ou null. */
export async function signIn(input: SignIn) {
  const { data, error } = await supabase.auth.signInWithPassword(input);
  return error
    ? { error: fr.errors[authErrorKind(error.code)], user: null }
    : { error: null, user: data.user };
}

/** Déconnexion : l'appareil cesse d'abord de recevoir les notifications de ce compte (ADR 0079). */
export async function signOut(): Promise<void> {
  await unregisterDevice().catch(() => undefined);
  await supabase.auth.signOut();
}

/**
 * Déconnexion de tous les appareils, comme sur le site : toutes les sessions du compte cessent,
 * y compris celle-ci (les autres au plus tard à l'expiration de leur jeton, une heure).
 */
export async function signOutEverywhere(): Promise<void> {
  await unregisterDevice().catch(() => undefined);
  await supabase.auth.signOut({ scope: "global" });
}
