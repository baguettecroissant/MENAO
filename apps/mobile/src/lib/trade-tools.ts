import { referenceCode } from "@menao/core";
import { TRADE_COLORS } from "@menao/ui-tokens";

/** Métiers voisins, montrés avec les mêmes outils. */
const SAME_TOOLS: Record<string, string> = { chauffagiste: "plombier", charpentier: "menuisier" };

/**
 * Métier dont on montre les outils, d'après son code (« plombier ») ou son libellé (« Jardinier /
 * paysagiste ») ; null pour un métier ajouté depuis l'administration.
 */
export function toolsTrade(trade: string | null | undefined): string | null {
  if (!trade) return null;
  const words = referenceCode(trade).split("-");
  const known = words.find((word) => word in TRADE_COLORS);
  if (known) return known;
  return words.map((word) => SAME_TOOLS[word]).find(Boolean) ?? null;
}

/**
 * Case de l'outil qui dit le mieux chaque métier, de gauche à droite puis en dessous : la prise de
 * l'électricien, les tuiles du couvreur, les clés du serrurier… (rangée « Par métier »).
 */
const EMBLEMS: Record<string, number> = {
  carreleur: 5,
  climaticien: 3,
  couvreur: 0,
  electricien: 1,
  etancheur: 0,
  facadier: 0,
  macon: 0,
  menuisier: 1,
  paysagiste: 2,
  peintre: 1,
  plaquiste: 4,
  plombier: 0,
  serrurier: 5,
  terrassier: 0,
};

export function emblemCell(code: string): number {
  return EMBLEMS[code] ?? 0;
}

/**
 * Planche des outils d'un métier (F-376) : trois colonnes, deux rangées de cases carrées. Même
 * dossier, même outil : la case vient de l'identifiant, comme sur le site (`TradeTools`, F-354).
 */
const COLUMNS = 3;
const ROWS = 2;
/** Au-delà de ce rapport largeur/hauteur, une seule rangée remplit la couverture. */
const WIDE = 2.2;

export type ToolsShow = "one" | "cover";
export type ToolsPlace = {
  width: number;
  height: number;
  left: number;
  top: number;
  mirror: boolean;
};

export function toolsPlace(
  box: { width: number; height: number },
  seed: string,
  show: ToolsShow,
  /** Case voulue dans une vignette ; sinon elle vient de l'identifiant. */
  chosen?: number,
): ToolsPlace {
  let sum = 7;
  for (const letter of seed) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  const mirror = show === "cover" && (sum >> 1) % 2 === 1;
  if (show === "cover" && box.width / box.height < WIDE) {
    // Couverture presque carrée : la planche entière, les six outils.
    const width = Math.max(box.width, (box.height * COLUMNS) / ROWS);
    const height = (width * ROWS) / COLUMNS;
    return {
      width,
      height,
      left: (box.width - width) / 2,
      top: (box.height - height) / 2,
      mirror,
    };
  }
  const width = Math.max(box.width, box.height * COLUMNS);
  const cell = width / COLUMNS;
  const tool = chosen ?? sum % (COLUMNS * ROWS);
  const at = show === "cover" ? 0.5 : (tool % COLUMNS) / (COLUMNS - 1);
  const row = show === "cover" ? sum % ROWS : Math.floor(tool / COLUMNS);
  return {
    width,
    height: cell * ROWS,
    left: (box.width - width) * at,
    top: box.height / 2 - (row + 0.5) * cell,
    mirror,
  };
}
