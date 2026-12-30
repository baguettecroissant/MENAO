import { OTHER_SECTOR, buildTower, type Tower, type TowerInput } from "@menao/core";
import type { Overview } from "./overview";

/**
 * Accueil de la direction (F-479, ADR 0640) : le cap en quatre chiffres et la carte des demandes qui
 * manquent, tirés de la vue d'ensemble et de la tour de contrôle.
 */

/** Artisans visés par le lancement dans les Alpes-Maritimes. */
export const ARTISANS_GOAL = 500;

/** Métiers montrés sur l'accueil ; les autres sont dans Croissance. */
const HOME_TRADES = 6;

export type Coverage = {
  sectors: number[];
  rows: { trade: string; label: string; cells: { key: string; onTime: number; total: number }[] }[];
};

export type HomeCap = {
  artisans: { online: number; added: number };
  requests: { month: string; received: number; due: number };
  quotes: { signed: number; cents: number };
  paying: { count: number; monthlyCents: number };
};

/** Artisans servis sur artisans inscrits, par métier et par secteur ; les métiers en retard d'abord. */
function coverageOf(tower: Tower): Coverage {
  const sectors = tower.sectors.filter((sector) => sector.number !== OTHER_SECTOR);
  const rows = tower.trades.map((trade) => {
    const cells = sectors.flatMap((sector) =>
      tower.cells.filter((cell) => cell.trade === trade.code && cell.sector === sector.number),
    );
    return {
      trade: trade.code,
      label: trade.label,
      late: cells.reduce((sum, cell) => sum + cell.late, 0),
      size: cells.reduce((sum, cell) => sum + cell.tracked, 0),
      cells: cells.map((cell) => ({
        key: cell.key,
        onTime: cell.tracked - cell.late,
        total: cell.tracked,
      })),
    };
  });
  return {
    sectors: sectors.map((sector) => sector.number),
    rows: rows
      .sort((a, b) => b.late - a.late || b.size - a.size)
      .slice(0, HOME_TRADES)
      .map(({ trade, label, cells }) => ({ trade, label, cells })),
  };
}

export function homeDirection(
  overview: Overview | null,
  towerInput: TowerInput | null,
  members: string[],
) {
  const tower = towerInput ? buildTower(towerInput) : null;
  const cap: HomeCap | null =
    overview && tower
      ? {
          artisans: { online: overview.artisans.visibles, added: overview.artisans.inscrits_30j },
          requests: {
            month: tower.month,
            received: Math.round(tower.totals.received),
            due: Math.round(tower.totals.due),
          },
          quotes: { signed: overview.devis.signes_30j, cents: overview.devis.signes_30j_cents },
          paying: {
            count: overview.abonnements.payants,
            monthlyCents: overview.abonnements.mrr_cents,
          },
        }
      : null;
  return { cap, coverage: tower ? coverageOf(tower) : null, members };
}
