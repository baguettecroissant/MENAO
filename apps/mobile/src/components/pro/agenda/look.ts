import { addressWithPlace } from "@menao/core";
import { AGENDA_COLORS, type AgendaColor } from "@menao/ui-tokens";
import type { ViewStyle } from "react-native";
import { fr } from "@/i18n/fr";
import type { AgendaChantierInfo, AgendaEntry } from "@/lib/pro-agenda";

const t = fr.proAgenda;

/**
 * Couleurs de l'agenda (F-451, ADR 0613) : trois, douces, les mêmes que sur le site. Le type est
 * toujours écrit sur la carte, il n'y a pas de légende.
 */
export function colorOf(item: AgendaEntry): AgendaColor {
  if (item.secretary || item.kind === "visite") return AGENDA_COLORS.client;
  if (item.kind === "chantier" || item.kind === "demarrage") return AGENDA_COLORS.chantier;
  if (item.kind === "propose") return AGENDA_COLORS.propose;
  return AGENDA_COLORS.perso;
}

/** Couleurs d'un jour de chantier. */
export const AGENDA_WORK = AGENDA_COLORS.chantier;

/** Fond d'une carte ; un créneau seulement proposé garde un contour pointillé. */
export function cardStyle(item: AgendaEntry): ViewStyle {
  const c = colorOf(item);
  return item.kind === "propose"
    ? { backgroundColor: c.bg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge }
    : { backgroundColor: c.bg };
}

/** Type en un mot : « Visite », « Chantier », « Perso »… (un RDV pris par Manon est une visite). */
export const kindLabel = (item: AgendaEntry): string =>
  item.secretary ? t.kinds.visite : t.kinds[item.kind];

/** Titre affiché : nom de l'appelant pour Manon, titre sinon, type à défaut. */
export const titleOf = (item: AgendaEntry): string =>
  item.secretary ? item.secretary.caller : item.title || kindLabel(item);

/** Lieu affiché : l'adresse du créneau, sinon la commune de l'appelant pour Manon. */
export const placeOf = (item: AgendaEntry): string | null =>
  item.place ?? item.secretary?.city ?? null;

/** « Camille Martin · Nice » : le client et sa ville, sans le code postal. */
export const detailOf = (item: AgendaEntry): string | null =>
  [item.client, placeOf(item)?.replace(/^\d{5}\s+/, "")].filter(Boolean).join(" · ") || null;

/** Où aller : l'adresse du chantier avec sa ville, sinon le lieu du créneau. */
export const whereOf = (item: AgendaEntry, info: AgendaChantierInfo | null): string | null =>
  info?.adresse ? addressWithPlace(info.adresse, info.place) : placeOf(item);
