import { COMMERCIAL_SECTORS, type Tower, type TowerAction } from "@menao/core";
import { fr } from "@/i18n/fr";

/**
 * Textes de la tour de contrôle (ADR 0420) partagés par l'écran et par le résumé de la vue
 * d'ensemble (ADR 0422) : nom d'une case, phrase d'une action du jour, résumé du mois.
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

export type TowerSummary = {
  tracked: number;
  onTime: number;
  late: number;
  cellsLate: number;
  /** Budget conseillé et budget en cours, par jour (centimes). */
  advisedDaily: number;
  dailyBudget: number;
  /** Premières actions du jour. */
  actions: { cell: string; place: string; text: string }[];
  /** Actions du jour non montrées. */
  more: number;
};

const SUMMARY_ACTIONS = 3;

/** Résumé de la tour pour la vue d'ensemble : artisans à l'heure, cases en retard, actions. */
export function towerSummary(tower: Tower): TowerSummary {
  const { totals } = tower;
  return {
    tracked: totals.tracked,
    onTime: totals.onTime,
    late: totals.late,
    cellsLate: totals.cellsLate,
    advisedDaily: totals.advisedDaily,
    dailyBudget: totals.dailyBudget,
    actions: tower.actions.slice(0, SUMMARY_ACTIONS).map((action) => ({
      cell: action.cell,
      place: `${tradeLabel(tower, action.trade)} · ${sectorName(action.sector)}`,
      text: towerActionText(action, tower),
    })),
    more: Math.max(0, tower.actions.length - SUMMARY_ACTIONS),
  };
}
