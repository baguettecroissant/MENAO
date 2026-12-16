import { z } from "zod";

/**
 * IBAN de l'artisan (lot 113, F-298, ADR 0491), facultatif : affiché sur le lien de paiement du
 * client et imprimé sur ses factures à régler. Format (pays, clé, 11 à 30 caractères) et clé de
 * contrôle modulo 97 (ISO 13616), comme `app.iban_valid` en base. Partagé par le site et l'appli.
 */
export const IBAN_PATTERN = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/;

/** Saisie ramenée à la forme enregistrée : sans espaces ni tirets, en capitales. */
export function normalizeIban(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

/** Format et clé de contrôle (modulo 97 égal à 1). */
export function isValidIban(value: string): boolean {
  const iban = normalizeIban(value);
  if (!IBAN_PATTERN.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const char of moved) {
    const code = char.charCodeAt(0);
    // Lettres : A = 10 … Z = 35 (deux chiffres) ; chiffres : eux-mêmes.
    rest = code >= 65 ? (rest * 100 + (code - 55)) % 97 : (rest * 10 + (code - 48)) % 97;
  }
  return rest === 1;
}

/** Affichage par groupes de quatre : « FR76 3000 6000 0112 3456 7890 189 ». */
export function formatIban(value: string): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, "$1 ");
}

/** Champ du formulaire : vide (retiré) ou IBAN valide. */
export const ibanSchema = z
  .string()
  .trim()
  .transform(normalizeIban)
  .refine((v) => v === "" || isValidIban(v), {
    error: "IBAN invalide : vérifiez les caractères et la clé (FR76…).",
  })
  .transform((v) => (v === "" ? null : v));
