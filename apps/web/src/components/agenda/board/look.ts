import type { ArtisanStage } from "@menao/core";
import { AGENDA_COLORS, type AgendaColor } from "@menao/ui-tokens";
import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";

const t = fr.pro.agenda;

/**
 * Couleurs de l'agenda (F-450, ADR 0612) : trois, douces, les mêmes dans l'appli. Le type est
 * toujours écrit sur la carte, il n'y a pas de légende.
 */
export function colorOf(item: AgendaItem): AgendaColor {
  if (item.secretary || item.kind === "visite") return AGENDA_COLORS.client;
  if (item.kind === "chantier" || item.kind === "demarrage") return AGENDA_COLORS.chantier;
  if (item.kind === "propose") return AGENDA_COLORS.propose;
  return AGENDA_COLORS.perso;
}

/** Couleurs d'un jour de chantier. */
export const AGENDA_WORK = AGENDA_COLORS.chantier;

/** Fond et texte d'une carte ; un créneau seulement proposé garde un contour pointillé. */
export function cardStyle(item: AgendaItem): CSSProperties {
  const c = colorOf(item);
  return item.kind === "propose"
    ? { backgroundColor: c.bg, border: `1.5px dashed ${c.edge}` }
    : { backgroundColor: c.bg };
}

/** Métier et photo de chaque chantier (lot 103) : vignette du chantier. */
export type AgendaChantierLook = {
  stage: ArtisanStage | null;
  trade: string | null;
  photo: string | null;
};

/** Type en un mot : « Visite », « Chantier », « Perso »… (un RDV pris par Manon est une visite). */
export const kindLabel = (item: AgendaItem): string =>
  item.secretary ? t.kinds.visite : t.kinds[item.kind];

/** Titre affiché : nom de l'appelant pour Manon, titre sinon, type à défaut. */
export const titleOf = (item: AgendaItem): string =>
  item.secretary ? item.secretary.callerName : item.title || kindLabel(item);

/** Ville sans le code postal, pour les cartes : « Nice ». */
export const townOf = (item: AgendaItem) =>
  (item.place ?? item.secretary?.city ?? "").replace(/^\d{5}\s+/, "") || null;

/** Lieu affiché : l'adresse du créneau, sinon la commune de l'appelant pour Manon. */
export const placeOf = (item: AgendaItem) => item.place ?? item.secretary?.city ?? null;
