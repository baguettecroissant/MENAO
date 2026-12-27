import type { AgendaItemKind, ArtisanStage, VisitConfirmation } from "@menao/core";
import { AGENDA_COLORS } from "@menao/ui-tokens";
import {
  CalendarOff,
  Clock,
  HardHat,
  Headset,
  Lock,
  Smartphone,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";

/** Calques de l'agenda (F-201) : un type d'élément, ou les rendez-vous pris par Manon. */
export type Layer = "visite" | "chantier" | "secretaire" | "creneau" | "occupe" | "propose";
export const LAYERS: readonly Layer[] = [
  "visite",
  "chantier",
  "secretaire",
  "creneau",
  "occupe",
  "propose",
];

export const layerOf = (item: AgendaItem): Layer =>
  item.secretary ? "secretaire" : item.kind === "demarrage" ? "chantier" : (item.kind as Layer);

type Look = {
  /** Bloc dans la grille, bande, pastille de la fiche : fond, texte, contour. */
  block: CSSProperties;
  /** Point de couleur (mois, bande des jours, calques, légende). */
  dot: CSSProperties;
  icon: LucideIcon;
};

const filled = (c: { bg: string; fg: string }): CSSProperties => ({
  backgroundColor: c.bg,
  color: c.fg,
});
const { visite, chantier, secretaire, creneau, occupe, propose } = AGENDA_COLORS;

/**
 * Couleurs franches (lot 6, F-333, ADR 0516) : blocs pleins à texte blanc, une couleur par type,
 * la même dans l'appli (`AGENDA_COLORS`) ; visite bleue, chantier orange (quelle que soit son
 * étape), Manon rose foncé, perso anthracite ; occupé en hachures grises, proposé en pointillés.
 * Une icône double toujours la couleur.
 */
export const LOOKS: Record<Layer, Look> = {
  visite: { block: filled(visite), dot: { backgroundColor: visite.bg }, icon: UserRound },
  chantier: { block: filled(chantier), dot: { backgroundColor: chantier.bg }, icon: HardHat },
  secretaire: { block: filled(secretaire), dot: { backgroundColor: secretaire.bg }, icon: Headset },
  creneau: { block: filled(creneau), dot: { backgroundColor: creneau.bg }, icon: Lock },
  occupe: {
    block: {
      backgroundColor: occupe.bg,
      backgroundImage: `repeating-linear-gradient(135deg, ${occupe.bg} 0 6px, ${occupe.stripe} 6px 12px)`,
      color: occupe.fg,
      border: `1px solid ${occupe.border}`,
    },
    dot: {
      backgroundImage: `repeating-linear-gradient(135deg, ${occupe.border} 0 2px, ${occupe.bg} 2px 4px)`,
      boxShadow: `inset 0 0 0 1px ${occupe.border}`,
    },
    icon: Smartphone,
  },
  propose: {
    block: {
      backgroundColor: propose.bg,
      color: propose.fg,
      border: `2px dashed ${propose.border}`,
    },
    dot: { backgroundColor: propose.bg, boxShadow: `inset 0 0 0 1.5px ${propose.border}` },
    icon: Clock,
  },
};

export const lookOf = (item: AgendaItem) => LOOKS[layerOf(item)];

/** Métier et photo de chaque chantier (lot 103) : vignette des bandes de la semaine. */
export type AgendaChantierLook = {
  stage: ArtisanStage | null;
  trade: string | null;
  photo: string | null;
};

/** Icône du démarrage simple (chantier sans jours de travaux). */
export const START_ICON = HardHat;
export const BLOCKED_ICON = CalendarOff;

const t = fr.pro.agenda;

/** Libellé court du type : « Visite », « Chantier », « Pris par Manon »… */
export function kindLabel(item: AgendaItem): string {
  if (item.secretary) return t.details.secretaryKind;
  return t.kinds[item.kind as AgendaItemKind];
}

/** Titre affiché : nom de l'appelant pour Manon, titre sinon, type à défaut. */
export function titleOf(item: AgendaItem): string {
  if (item.secretary) return item.secretary.callerName;
  return item.title || kindLabel(item);
}

/** Lieu affiché : l'adresse du créneau, sinon la commune de l'appelant pour Manon. */
export const placeOf = (item: AgendaItem) => item.place ?? item.secretary?.city ?? null;

/** Réponse du client au rappel de la veille (F-333) : « Confirmé », « En attente », « À décaler ». */
export const confirmationLabel = (c: VisitConfirmation) => t.board.confirmation[c];
