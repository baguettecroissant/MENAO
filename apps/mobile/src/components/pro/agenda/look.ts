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
import { fr } from "@/i18n/fr";
import type { AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";

const { colors } = theme;

/** Couleur par type, comme la maquette lot 89 : visite bleue, chantier vert, Manon violette. */
export type Look = { fg: string; bg: string; bar: string; icon: LucideIcon; dashed?: boolean };

export const LOOKS = {
  visite: {
    fg: colors["primary-strong"],
    bg: colors["primary-soft"],
    bar: colors.primary,
    icon: UserRound,
  },
  chantier: { fg: colors.success, bg: colors["success-soft"], bar: colors.success, icon: HardHat },
  secretaire: { fg: colors.violet, bg: colors["violet-soft"], bar: colors.violet, icon: Headset },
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
  if (item.kind === "demarrage") return LOOKS.chantier;
  return LOOKS[item.kind];
}

const t = fr.proAgenda;

export const kindLabel = (item: AgendaEntry) =>
  item.secretary ? t.board.panel.secretary : t.kinds[item.kind as AgendaItemKind];

/** Titre affiché : appelant pour Manon, titre sinon, type à défaut. */
export const titleOf = (item: AgendaEntry) =>
  item.secretary ? item.secretary.caller : item.title || kindLabel(item);

export const placeOf = (item: AgendaEntry) => (item.secretary ? item.secretary.city : item.place);
