import "server-only";
import { parisToday } from "@menao/core";
import { env } from "@/env";
import { argentDemo } from "../demo/argent";
import { artisansDemo } from "../demo/artisans";
import { equipeDemo } from "../demo/equipe";
import { demoHome } from "../demo/home";
import { pilotageDemo } from "../demo/pilotage";
import { demoStaff } from "../demo/pilotage-monde";
import { demoFeed } from "../demo/pilotage-suivi";
import { suiviDemo } from "../demo/suivi";
import { demoTasks } from "../demo/tasks";
import { demoJobSize, demoTowerInput } from "../demo/tower";
import type { AdminDemoViews } from "../demo/types";
import { demoToday } from "../demo/world";
import { homeDirection } from "../home";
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
  // Ce que chacun verrait vraiment, avec ses droits.
  accueil: (_, access) => ({
    tasks: demoTasks(access),
    activity: demoFeed(access),
    direction:
      access.role === "admin"
        ? homeDirection(
            demoHome().overview,
            demoTowerInput(parisToday()),
            demoStaff().map((member) => member.prenom),
          )
        : null,
  }),
  "a-traiter": (_, access) => ({ tasks: demoTasks(access) }),
  "tour-de-controle": () => {
    const today = demoToday(parisToday());
    return {
      input: demoTowerInput(parisToday()),
      // Relevé Meta réussi ce matin, une campagne de Meta encore sans campagne ici (ADR 0424).
      sync: {
        status: "ok" as const,
        error: null,
        attemptedAt: `${parisToday()}T05:20:00Z`,
        syncedAt: `${parisToday()}T05:20:00Z`,
        campaigns: 3,
        days: 21,
        unlinked: [{ id: "120210000000099", name: "Test audience large, Alpes-Maritimes" }],
      },
      jobSize: demoJobSize(),
      months: recentMonths(today),
      monthParam: null,
      siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ""),
    };
  },
};
