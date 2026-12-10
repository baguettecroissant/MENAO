import {
  BrickWall,
  Building,
  Grid3x3,
  Hammer,
  House,
  KeyRound,
  Layers,
  type LucideIcon,
  PaintRoller,
  Shovel,
  Snowflake,
  Trees,
  Umbrella,
  Wrench,
  Zap,
} from "lucide-react-native";

/** Icône de chaque métier du référentiel ; un métier ajouté depuis le back-office prend le marteau. */
const TRADE_ICONS: Record<string, LucideIcon> = {
  electricien: Zap,
  plombier: Wrench,
  climaticien: Snowflake,
  macon: BrickWall,
  peintre: PaintRoller,
  plaquiste: Layers,
  carreleur: Grid3x3,
  menuisier: Hammer,
  couvreur: House,
  etancheur: Umbrella,
  facadier: Building,
  serrurier: KeyRound,
  terrassier: Shovel,
  paysagiste: Trees,
};

export function tradeIcon(code: string): LucideIcon {
  return TRADE_ICONS[code] ?? Hammer;
}
