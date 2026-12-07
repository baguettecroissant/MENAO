import type { TenderStatus } from "@menao/core";
import { Check, Send, X } from "lucide-react";

/**
 * Une couleur par état d'appel d'offres (lot 103, ADR 0445) : en cours orange, envoyé bleu,
 * retenu vert, non retenu gris. Partagée par les cartes de la liste et l'en-tête de la fiche.
 */
export const TENDER_TONES: Record<TenderStatus, { fg: string; bg: string; icon: typeof Send }> = {
  en_cours: { fg: "#c2410c", bg: "#ffedd5", icon: Send },
  envoye: { fg: "var(--color-primary-strong)", bg: "var(--color-primary-soft)", icon: Send },
  retenu: { fg: "var(--color-success)", bg: "var(--color-success-soft)", icon: Check },
  perdu: { fg: "var(--color-label)", bg: "var(--color-background)", icon: X },
};
export const TENDER_STATUSES: TenderStatus[] = ["en_cours", "envoye", "retenu", "perdu"];
export const tenderTone = (status: string) =>
  TENDER_TONES[status as TenderStatus] ?? TENDER_TONES.perdu;
