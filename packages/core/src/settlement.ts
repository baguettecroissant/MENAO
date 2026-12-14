/**
 * Règlements notés par l'entreprise (lot 111 C1, ADR 0481) : virement, chèque, espèces ou carte
 * hors MENAO reçus directement. Un règlement noté est un paiement payé, sans Stripe ; mêmes
 * règles en base (public.artisan_record_settlement). MENAO ne touche aucun argent (règle 12).
 * Logique pure, aussi chargée par Deno.
 */
import type { ChantierStatus } from "./chantier-state";
import type { PaymentKind } from "./payment";

export const SETTLEMENT_METHODS = ["virement", "cheque", "especes", "carte_hors_menao"] as const;
export type SettlementMethod = (typeof SETTLEMENT_METHODS)[number];

/** Moyen d'un paiement : Stripe (en ligne, par MENAO) ou noté par l'entreprise. */
export const PAYMENT_METHODS = ["stripe", ...SETTLEMENT_METHODS] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isRecordedSettlement(method: string | null | undefined): boolean {
  return (SETTLEMENT_METHODS as readonly string[]).includes(method ?? "");
}

export const SETTLEMENT_REFERENCE_MAX_LENGTH = 140;
/** Un règlement se note jusqu'à un an après sa réception. */
export const SETTLEMENT_MAX_AGE_DAYS = 366;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function dayNumber(date: string): number | null {
  const m = ISO_DATE.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    return null;
  }
  return t / 86_400_000;
}

/** Date de réception (AAAA-MM-JJ) contrôlée par rapport à aujourd'hui (heure de Paris). */
export function settlementDateError(
  receivedOn: string,
  today: string,
): "invalide" | "futur" | "trop_ancien" | null {
  const day = dayNumber(receivedOn);
  const now = dayNumber(today);
  if (day === null || now === null) return "invalide";
  if (day > now) return "futur";
  if (day < now - SETTLEMENT_MAX_AGE_DAYS) return "trop_ancien";
  return null;
}

/**
 * Espèces : au-delà de ce montant, l'écran prévient (sans bloquer).
 * TODO(legal) : plafond des paiements en espèces entre un particulier et un professionnel.
 */
export const CASH_ADVICE_MAX_CENTS = 100_000;

export function cashAboveAdvice(method: string, amountCents: number): boolean {
  return method === "especes" && amountCents > CASH_ADVICE_MAX_CENTS;
}

/** Étape qui se note selon l'état du chantier : acompte, démarrage ou solde. */
export function settleableKinds(status: ChantierStatus): PaymentKind[] {
  if (status === "devis_signe") return ["acompte"];
  if (status === "en_cours" || status === "travaux_termines" || status === "reserves_a_lever") {
    return ["demarrage"];
  }
  if (status === "receptionne") return ["solde"];
  return [];
}
