/**
 * Paiement en 2, 3 ou 4 fois d'un chantier (F-447, ADR 0609) : proposé par Alma sur la page de
 * paiement Stripe de l'artisan. L'artisan reçoit toute la somme, le client rembourse Alma. MENAO ne
 * touche pas l'argent et ne prend rien (CLAUDE.md règle 12). Les bornes et les tarifs sont ceux
 * publiés par Stripe, relevés le 28/12/2026.
 * TODO(legal) : crédit à la consommation depuis le 20/11/2026 ; textes, statut de l'artisan et de
 * MENAO (intermédiaire de crédit) à faire valider avant d'activer Alma en production.
 */

/** Montant d'un paiement accepté par Alma : de 50 à 5 000 €. */
export const INSTALLMENTS_MIN_CENTS = 5_000;
export const INSTALLMENTS_MAX_CENTS = 500_000;

export const INSTALLMENT_COUNTS = [2, 3, 4] as const;
export type InstallmentCount = (typeof INSTALLMENT_COUNTS)[number];

/** Frais Stripe payés par l'artisan : points de base (1/100 de %) et part fixe en centimes. */
export const INSTALLMENT_FEES: Record<InstallmentCount, { rateBp: number; fixedCents: number }> = {
  2: { rateBp: 390, fixedCents: 30 },
  3: { rateBp: 450, fixedCents: 30 },
  4: { rateBp: 585, fixedCents: 30 },
};

/** Le montant peut être payé en plusieurs fois. */
export function installmentsAmountOk(amountCents: number): boolean {
  return (
    Number.isInteger(amountCents) &&
    amountCents >= INSTALLMENTS_MIN_CENTS &&
    amountCents <= INSTALLMENTS_MAX_CENTS
  );
}

/** Frais retenus à l'artisan pour un paiement en plusieurs fois, arrondis au centime. */
export function installmentFeeCents(amountCents: number, count: InstallmentCount): number {
  const { rateBp, fixedCents } = INSTALLMENT_FEES[count];
  return Math.round((amountCents * rateBp) / 10_000) + fixedCents;
}

/**
 * Où en est l'artisan : « formule » (pas comprise), « compte » (paiements pas encore activés),
 * « entreprise » (Alma n'accepte pas les entrepreneurs individuels), « verification » (Alma n'a
 * pas encore répondu) ou « pret » (il peut l'activer).
 */
export type InstallmentsStep = "formule" | "compte" | "entreprise" | "verification" | "pret";

export type InstallmentsSettings = { step: InstallmentsStep; enabled: boolean };

/** Lecture prudente de `artisan_installments` ; null si la base ne la connaît pas encore. */
export function parseInstallments(value: unknown): InstallmentsSettings | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (typeof r.formule !== "boolean") return null;
  const step: InstallmentsStep = !r.formule
    ? "formule"
    : r.individuel === true
      ? "entreprise"
      : r.compte !== true
        ? "compte"
        : r.alma === "active"
          ? "pret"
          : "verification";
  return { step, enabled: step === "pret" && r.actif === true };
}
