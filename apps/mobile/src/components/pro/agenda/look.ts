import type { AgendaItemKind } from "@menao/core";
import {
  CalendarClock,
  HardHat,
  Headset,
  Lock,
  Smartphone,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { STAGE_TONES } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import type { AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";

const { colors } = theme;

/**
 * Couleur par type. Lot 101 (ADR 0443) : la couleur de l'étape, la même que dans la liste des
 * chantiers et sur l'accueil (visite violette, démarrage ambre, jour de travaux orange) ; Manon
 * passe en rose pour ne pas se confondre avec les visites (lot 89 : Manon violette).
 */
export type Look = { fg: string; bg: string; bar: string; icon: LucideIcon; dashed?: boolean };

export const LOOKS = {
  visite: {
    fg: STAGE_TONES.visite.fg,
    bg: STAGE_TONES.visite.bg,
    bar: STAGE_TONES.visite.fg,
    icon: UserRound,
  },
  demarrage: {
    fg: STAGE_TONES.signe.fg,
    bg: STAGE_TONES.signe.bg,
    bar: STAGE_TONES.signe.fg,
    icon: HardHat,
  },
  chantier: {
    fg: STAGE_TONES.travaux.fg,
    bg: STAGE_TONES.travaux.bg,
    bar: STAGE_TONES.travaux.fg,
    icon: HardHat,
  },
  secretaire: { fg: "#be185d", bg: "#fce7f3", bar: "#db2777", icon: Headset },
  creneau: {
    fg: colors.label,
    bg: colors.background,
    bar: colors["subtle-foreground"],
    icon: Lock,
  },
  occupe: {
    fg: colors["muted-foreground"],
    bg: colors.background,
    bar: colors["border-strong"],
    icon: Smartphone,
  },
  propose: {
    fg: colors["primary-strong"],
    bg: colors.surface,
    bar: colors.primary,
    icon: CalendarClock,
    dashed: true,
  },
} satisfies Record<string, Look>;

export function lookOf(item: AgendaEntry): Look {
  if (item.secretary) return LOOKS.secretaire;
  if (item.kind === "demarrage") return LOOKS.demarrage;
  return LOOKS[item.kind];
}

const t = fr.proAgenda;

export const kindLabel = (item: AgendaEntry) =>
  item.secretary ? t.board.panel.secretary : t.kinds[item.kind as AgendaItemKind];

/** Titre affiché : appelant pour Manon, titre sinon, type à défaut. */
export const titleOf = (item: AgendaEntry) =>
  item.secretary ? item.secretary.caller : item.title || kindLabel(item);

export const placeOf = (item: AgendaEntry) => (item.secretary ? item.secretary.city : item.place);
