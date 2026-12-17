import { VAT_REGIMES } from "@menao/core";
import { z } from "zod";
import { messages } from "./messages";

/**
 * « Ma TVA » (lot 118, F-311, ADR 0502) : régime, option sur les débits, immatriculation et
 * capital social, partagés par le site et l'appli. Mêmes bornes que `save_vat_settings` en base.
 */
export const VAT_IMMATRICULATION_LIMITS = { min: 3, max: 120 } as const;
/** Capital social au plus (en centimes), comme la contrainte de la base : un milliard d'euros. */
export const VAT_CAPITAL_MAX_CENTS = 100_000_000_000;

/**
 * Montant en euros saisi (« 1 500 », « 7500,50 », « 10 000.5 € ») en centimes entiers (règle 5).
 * undefined si la saisie n'est pas un montant positif à deux décimales au plus.
 */
export function eurosToCents(value: string): number | undefined {
  const cleaned = value.replace(/[\s€]/g, "").replace(",", ".");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return undefined;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : undefined;
}

/** Centimes vers la saisie en euros (« 1500 », « 7500,50 ») ; vide sans montant. */
export function centsToEurosInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isSafeInteger(cents) || cents < 0) return "";
  const rest = cents % 100;
  return rest === 0
    ? String(Math.trunc(cents / 100))
    : `${Math.trunc(cents / 100)},${String(rest).padStart(2, "0")}`;
}

/**
 * Formulaire « Ma TVA » : capital en euros (texte), rendu en centimes entiers ; vide = null.
 * L'option sur les débits est refusée en franchise en base.
 */
export const vatSettingsSchema = z
  .object({
    regime: z.enum(VAT_REGIMES, { error: messages.vatRegimeRequired }),
    debits: z.boolean(),
    immatriculation: z
      .string()
      .trim()
      .refine(
        (v) =>
          v === "" ||
          (v.length >= VAT_IMMATRICULATION_LIMITS.min &&
            v.length <= VAT_IMMATRICULATION_LIMITS.max),
        { error: messages.vatImmatriculationInvalid },
      )
      .transform((v) => (v === "" ? null : v)),
    capital: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const cents = eurosToCents(v);
        if (cents === undefined || cents > VAT_CAPITAL_MAX_CENTS) {
          ctx.addIssue({ code: "custom", message: messages.vatCapitalInvalid });
          return z.NEVER;
        }
        return cents;
      }),
  })
  .superRefine((v, ctx) => {
    if (v.regime === "franchise" && v.debits) {
      ctx.addIssue({ code: "custom", path: ["debits"], message: messages.vatDebitsFranchise });
    }
  });

export type VatSettingsInput = z.input<typeof vatSettingsSchema>;
export type VatSettings = z.output<typeof vatSettingsSchema>;
