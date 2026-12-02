import "server-only";
import { buildTower, parisToday } from "@menao/core";
import { env } from "@/env";
import { towerSummary } from "../control-tower-text";
import { argentDemo } from "../demo/argent";
import { artisansDemo } from "../demo/artisans";
import { equipeDemo } from "../demo/equipe";
import { demoHome } from "../demo/home";
import { pilotageDemo } from "../demo/pilotage";
import { suiviDemo } from "../demo/suivi";
import { demoTowerInput } from "../demo/tower";
import type { AdminDemoViews } from "../demo/types";
import { demoToday } from "../demo/world";
import { recentMonths } from "../lead-targets";

/**
 * Vues de démonstration (ADR 0423) : données fictives, sans aucune lecture de la base. Une vue
 * absente d'ici garde ses vraies données.
 */
export const ADMIN_DEMO_VIEWS: AdminDemoViews = {
  ...suiviDemo,
  ...artisansDemo,
  ...argentDemo,
  ...equipeDemo,
  ...pilotageDemo,
  accueil: () => ({
    ...demoHome(),
    leadAlerts: 3,
    paceAlerts: 1,
    tower: towerSummary(buildTower(demoTowerInput(parisToday()))),
  }),
  "tour-de-controle": () => {
    const today = demoToday(parisToday());
    return {
      input: demoTowerInput(parisToday()),
      months: recentMonths(today),
      monthParam: null,
      siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ""),
    };
  },
};
