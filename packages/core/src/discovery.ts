/**
 * Découverte de l'application sans compte (F-244, lot 100, ADR 0442) : pages de bienvenue vues une
 * seule fois, projet gardé sur le téléphone avant l'ouverture des demandes, jauge du mot de passe
 * de l'inscription allégée.
 */

/** Pages de bienvenue déjà vues sur ce téléphone (affichées une seule fois). */
export const WELCOME_SEEN_KEY = "menao.bienvenue.v1";

/**
 * Projet décrit avant l'ouverture des demandes (ADR 0387) : gardé sur le téléphone, jamais envoyé
 * aux artisans, repris dans la saisie le jour de l'ouverture.
 */
export const LAUNCH_DRAFT_KEY = "menao.projet-garde.v1";

/** Longueur minimale d'un mot de passe (même règle que `passwordSchema`). */
const PASSWORD_MIN = 8;

/** Niveau de la jauge : 0 trop court, puis 1 (moyen) à 4 (très solide). */
export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

/**
 * Jauge indicative du mot de passe, sous le champ de l'inscription. Elle n'empêche rien : seule la
 * longueur minimale est exigée (`passwordSchema`). Un point par critère au-delà du minimum :
 * 12 caractères, minuscules et majuscules, chiffre ou symbole.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length < PASSWORD_MIN) return 0;
  let score = 1;
  if (password.length >= 12) score += 1;
  if (/\p{Ll}/u.test(password) && /\p{Lu}/u.test(password)) score += 1;
  if (/[^\p{L}]/u.test(password)) score += 1;
  return score as PasswordStrength;
}

/** Projet gardé avant l'ouverture : texte saisi, nombre de photos, urgence. */
export type LaunchDraft = { text: string; photos: number; urgent: boolean };

/** Relit un projet gardé (texte de la mémoire du téléphone) ; null s'il est vide ou illisible. */
export function parseLaunchDraft(raw: string | null): LaunchDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<LaunchDraft>;
    const text = typeof value.text === "string" ? value.text.trim() : "";
    if (!text) return null;
    return {
      text,
      photos:
        typeof value.photos === "number" && value.photos > 0
          ? Math.min(Math.floor(value.photos), 10)
          : 0,
      urgent: value.urgent === true,
    };
  } catch {
    return null;
  }
}
