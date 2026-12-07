import type { AgendaItemKind, ArtisanStage } from "@menao/core";
import { STAGE_COLORS } from "@menao/ui-tokens";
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
  /** Bloc dans la grille : fond, texte, filet de gauche. */
  block: string;
  /** Point de couleur (mois, bande des jours). */
  dot: string;
  /** Pastille de la fiche. */
  chip: string;
  icon: LucideIcon;
};

/**
 * Couleur par type (lot 103, F-247, ADR 0445), comme l'accueil et les chantiers : visite violette,
 * chantier dans la couleur de son étape (orange « Travaux » à défaut, voir `chantierTone`), Manon
 * en rose, perso et bureau en gris, créneau proposé en pointillés bleus.
 */
export const LOOKS: Record<Layer, Look> = {
  visite: {
    block: "bg-[#efe8ff] text-[#7c3aed] border-l-[#7c3aed]",
    dot: "bg-[#7c3aed]",
    chip: "bg-[#efe8ff] text-[#7c3aed]",
    icon: UserRound,
  },
  chantier: {
    block: "bg-[#ffedd5] text-[#c2410c] border-l-[#c2410c]",
    dot: "bg-[#c2410c]",
    chip: "bg-[#ffedd5] text-[#c2410c]",
    icon: HardHat,
  },
  secretaire: {
    block: "bg-[#fce7f3] text-[#db2777] border-l-[#db2777]",
    dot: "bg-[#db2777]",
    chip: "bg-[#fce7f3] text-[#db2777]",
    icon: Headset,
  },
  creneau: {
    block: "bg-background text-label border-l-subtle-foreground",
    dot: "bg-subtle-foreground",
    chip: "bg-background text-label",
    icon: Lock,
  },
  occupe: {
    block: "bg-background text-muted-foreground border-l-border-strong",
    dot: "bg-border-strong",
    chip: "bg-background text-muted-foreground",
    icon: Smartphone,
  },
  propose: {
    block: "bg-surface/80 text-primary-strong border border-dashed border-primary",
    dot: "bg-primary",
    chip: "bg-primary-soft text-primary-strong",
    icon: Clock,
  },
};

export const lookOf = (item: AgendaItem) => LOOKS[layerOf(item)];

/** Étape, métier et photo de chaque chantier (lot 103) : couleur des jours et des bandes. */
export type AgendaChantierLook = {
  stage: ArtisanStage | null;
  trade: string | null;
  photo: string | null;
};

/**
 * Couleur d'un jour de travaux ou d'un démarrage dans la couleur de l'étape du chantier ; null
 * pour les autres éléments (classes de `LOOKS`).
 */
export function chantierTone(
  item: AgendaItem,
  chantiers: Readonly<Record<string, AgendaChantierLook>> | undefined,
): { fg: string; bg: string } | null {
  if (layerOf(item) !== "chantier" || !item.chantierId) return null;
  const stage = chantiers?.[item.chantierId]?.stage;
  return stage ? STAGE_COLORS[stage] : null;
}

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

/** Lieu affiché : commune de l'appelant pour Manon. */
export const placeOf = (item: AgendaItem) => (item.secretary ? item.secretary.city : item.place);
