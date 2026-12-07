import type { Database } from "@menao/db";
import type { ListTone } from "@/components/list-kit";

/**
 * Une seule couleur par état du devis, partout dans l'appli (lot 101, F-245, ADR 0443) : brouillon
 * en gris, envoyé en bleu, signé en vert, refusé en rouge ; la modification demandée en orange
 * (le client attend une nouvelle version). Liste des devis, compteurs et fiche du chantier.
 */
export type QuoteStatus = Database["public"]["Enums"]["quote_status"];

export const QUOTE_STATUS_TONE: Record<QuoteStatus, ListTone> = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  revision_demandee: "warning",
  remplace: "neutral",
};

/** Compteurs de la liste des devis : quatre états, la modification demandée compte en envoyé. */
export const QUOTE_GROUPS = ["brouillon", "envoye", "signe", "refuse"] as const;
export type QuoteGroup = (typeof QUOTE_GROUPS)[number];

/** Groupe d'un devis ; null pour une version remplacée (hors compteurs). */
export function quoteGroup(status: QuoteStatus): QuoteGroup | null {
  if (status === "remplace") return null;
  return status === "revision_demandee" ? "envoye" : status;
}
