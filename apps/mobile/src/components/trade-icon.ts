import {
  Blinds,
  BrickWall,
  Building2,
  Droplet,
  Grid2x2,
  Hammer,
  House,
  KeyRound,
  type LucideIcon,
  Paintbrush,
  Ruler,
  Snowflake,
  Tractor,
  Trees,
  Umbrella,
  Zap,
} from "lucide-react-native";

/** Icône de chaque métier du référentiel, la même que sur le site ; un métier ajouté depuis le back-office prend le marteau. */
const TRADE_ICONS: Record<string, LucideIcon> = {
  electricien: Zap,
  plombier: Droplet,
  climaticien: Snowflake,
  macon: BrickWall,
  peintre: Paintbrush,
  plaquiste: Ruler,
  carreleur: Grid2x2,
  menuisier: Blinds,
  couvreur: House,
  etancheur: Umbrella,
  facadier: Building2,
  serrurier: KeyRound,
  terrassier: Tractor,
  paysagiste: Trees,
};

export function tradeIcon(code: string): LucideIcon {
  return TRADE_ICONS[code] ?? Hammer;
}
