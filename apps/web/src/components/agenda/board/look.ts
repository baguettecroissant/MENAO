import type { AgendaItemKind } from "@menao/core";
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

/** Couleur par type, comme la maquette lot 89 : visite bleue, chantier vert, Manon violette. */
export const LOOKS: Record<Layer, Look> = {
  visite: {
    block: "bg-primary-soft text-primary-strong border-l-primary",
    dot: "bg-primary",
    chip: "bg-primary-soft text-primary-strong",
    icon: UserRound,
  },
  chantier: {
    block: "bg-success-soft text-success border-l-success",
    dot: "bg-success",
    chip: "bg-success-soft text-success",
    icon: HardHat,
  },
  secretaire: {
    block: "bg-[#ede9fe] text-[#6d28d9] border-l-[#6d28d9]",
    dot: "bg-[#6d28d9]",
    chip: "bg-[#ede9fe] text-[#6d28d9]",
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
