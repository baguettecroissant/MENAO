import type { AgendaItemKind } from "@menao/core";
import { AGENDA_COLORS } from "@menao/ui-tokens";
import {
  CalendarClock,
  HardHat,
  Headset,
  Lock,
  Smartphone,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import type { ViewStyle } from "react-native";
import { fr } from "@/i18n/fr";
import type { AgendaEntry } from "@/lib/pro-agenda";

/**
 * Couleurs franches de l'agenda (lot 6, F-333, ADR 0516) : blocs pleins à texte blanc, une couleur
 * par type (`AGENDA_COLORS`, la même que sur le site) et une icône sur chaque bloc. Le chantier
 * garde un seul orange quelle que soit l'étape ; l'occupé du téléphone est hachuré de gris, le
 * créneau proposé au client a un contour pointillé.
 */
export type LookKind = "visite" | "chantier" | "secretaire" | "creneau" | "occupe" | "propose";

export type Look = {
  kind: LookKind;
  fg: string;
  bg: string;
  /** Couleur du point (bande des jours, mois) et de la pastille de la légende. */
  bar: string;
  icon: LucideIcon;
  /** Contour (pointillé pour le proposé, plein pour l'occupé). */
  border?: string;
  dashed?: boolean;
  /** Hachures (occupé du téléphone). */
  stripe?: string;
};

const C = AGENDA_COLORS;

export const LOOKS = {
  visite: { kind: "visite", fg: C.visite.fg, bg: C.visite.bg, bar: C.visite.bg, icon: UserRound },
  chantier: {
    kind: "chantier",
    fg: C.chantier.fg,
    bg: C.chantier.bg,
    bar: C.chantier.bg,
    icon: HardHat,
  },
  secretaire: {
    kind: "secretaire",
    fg: C.secretaire.fg,
    bg: C.secretaire.bg,
    bar: C.secretaire.bg,
    icon: Headset,
  },
  creneau: { kind: "creneau", fg: C.creneau.fg, bg: C.creneau.bg, bar: C.creneau.bg, icon: Lock },
  occupe: {
    kind: "occupe",
    fg: C.occupe.fg,
    bg: C.occupe.bg,
    bar: C.occupe.fg,
    border: C.occupe.border,
    stripe: C.occupe.stripe,
    icon: Smartphone,
  },
  propose: {
    kind: "propose",
    fg: C.propose.fg,
    bg: C.propose.bg,
    bar: C.propose.border,
    border: C.propose.border,
    dashed: true,
    icon: CalendarClock,
  },
} satisfies Record<LookKind, Look>;

/** Ordre de la légende. */
export const LEGEND: readonly LookKind[] = [
  "visite",
  "chantier",
  "secretaire",
  "creneau",
  "occupe",
  "propose",
];

export function lookOf(item: AgendaEntry): Look {
  if (item.secretary) return LOOKS.secretaire;
  if (item.kind === "demarrage") return LOOKS.chantier;
  return LOOKS[item.kind];
}

/** Bord du bloc : pointillé pour le proposé, fin et gris pour l'occupé. */
export function blockBorder(look: Look): ViewStyle | null {
  if (!look.border) return null;
  return {
    borderWidth: look.dashed ? 1.5 : 1,
    borderStyle: look.dashed ? "dashed" : "solid",
    borderColor: look.border,
  };
}

/** Point d'un jour (bande, mois) : plein, ou anneau pour le proposé. */
export function dotStyle(look: Look): ViewStyle {
  return look.dashed
    ? { backgroundColor: look.bg, borderWidth: 1.5, borderColor: look.bar }
    : { backgroundColor: look.bar };
}

const t = fr.proAgenda;

export const kindLabel = (item: AgendaEntry) =>
  item.secretary ? t.board.panel.secretary : t.kinds[item.kind as AgendaItemKind];

/** Titre affiché : appelant pour Manon, titre sinon, type à défaut. */
export const titleOf = (item: AgendaEntry) =>
  item.secretary ? item.secretary.caller : item.title || kindLabel(item);

export const placeOf = (item: AgendaEntry) => (item.secretary ? item.secretary.city : item.place);
