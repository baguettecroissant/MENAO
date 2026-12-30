import { COMMERCIAL_SECTORS, type Tower, type TowerAction } from "@menao/core";
import { fr } from "@/i18n/fr";

/**
 * Textes de la tour de contrôle (ADR 0420) : nom d'une case et phrase d'une
 * action du jour.
 */

const t = fr.admin.tower;

export const sectorName = (number: number) =>
  COMMERCIAL_SECTORS.find((s) => s.number === number)?.name ?? t.grid.otherSector;

export const tradeLabel = (tower: Pick<Tower, "trades">, code: string) =>
  tower.trades.find((trade) => trade.code === code)?.label ?? code;

/** Phrase d'une action du jour : « Monter le budget de 5 € à 12 € par jour. » */
export function towerActionText(action: TowerAction, tower: Tower): string {
  const a = t.actions;
  const campaign = tower.campaigns.find((c) => c.id === action.campaign);
  switch (action.kind) {
    case "couper":
      return a.couper(campaign?.name ?? "", t.euros(campaign?.costPerRequest ?? 0));
    case "creer":
      return a.creer(t.euros(action.to));
    case "activer":
      return a.activer(t.euros(action.to));
    case "monter":
      return a.monter(t.euros(action.from), t.euros(action.to));
    case "baisser":
      return a.baisser(t.euros(action.from), t.euros(action.to));
    case "saisir":
      return a.saisir(campaign?.name ?? "");
    case "pause":
      return a.pause;
  }
}
