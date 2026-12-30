import "server-only";
import {
  addDays,
  COMMERCIAL_EMPLOIS,
  commercialOnboardingProgress,
  commercialOnboardingSteps,
  commercialReady,
  isFormationModule,
  parisToday,
  type CommercialOnboardingRaw,
  type FormationModule,
} from "@menao/core";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import { DEMO_RSAC, demoRibDate } from "./demo-space/money";
import { demoPortfolio } from "./demo-space/portfolio";

type Client = Awaited<ReturnType<typeof createClient>>;

const date = z.string().nullable();

/** État brut lu par `commercial_onboarding_state` (F-194, ADR 0394). */
export const onboardingStateSchema = z.object({
  // Indépendant ou salarié (ADR 0645) ; absent avant la migration.
  emploi: z.enum(COMMERCIAL_EMPLOIS).default("independant"),
  contrat_depose_le: date,
  contrat_signe_le: date,
  contrat: z.boolean(),
  rsac_numero: z.string().nullable(),
  rsac_greffe: z.string().nullable(),
  urssaf_deposee_le: date,
  rib_depose_le: date,
  ecran_installe_le: date,
  badge_vu_le: date,
  rappels: z.boolean(),
  push: z.boolean().default(false),
  // Informations de facturation (ADR 0397) ; absentes avant la migration.
  facturation: z.boolean().default(false),
  modules: z.record(z.string(), z.number().int()),
  meilleur_entrainement: z.number().int().nullable(),
  premier_prospect: z.boolean(),
});
export type OnboardingState = z.infer<typeof onboardingStateSchema>;

/** Données de la base vers la forme du cœur (étapes, badge). */
export function onboardingRaw(state: OnboardingState): CommercialOnboardingRaw {
  const modules: Partial<Record<FormationModule, number>> = {};
  for (const [key, score] of Object.entries(state.modules)) {
    if (isFormationModule(key)) modules[key] = score;
  }
  return {
    emploi: state.emploi,
    contractSignedOn: state.contrat_signe_le,
    rsacNumber: state.rsac_numero,
    urssafDepositedOn: state.urssaf_deposee_le,
    ribDepositedOn: state.rib_depose_le,
    homeScreenOn: state.ecran_installe_le,
    remindersOn: state.rappels,
    pushOn: state.push,
    billingDone: state.facturation,
    modules,
    bestTraining: state.meilleur_entrainement,
    firstBrief: state.premier_prospect,
  };
}

/** État, étapes, avancement et badge d'un conseiller ; null si la lecture échoue. */
export function onboardingView(state: OnboardingState, today = parisToday()) {
  const raw = onboardingRaw(state);
  const steps = commercialOnboardingSteps(raw, today);
  return {
    state,
    raw,
    steps,
    progress: commercialOnboardingProgress(steps),
    ready: commercialReady(raw),
    today,
  };
}
export type OnboardingView = ReturnType<typeof onboardingView>;

export async function getOnboarding(supabase: Client): Promise<OnboardingView | null> {
  const { data, error } = await supabase.rpc("commercial_onboarding_state");
  if (error) return null;
  const parsed = onboardingStateSchema.safeParse(data);
  return parsed.success ? onboardingView(parsed.data) : null;
}

/**
 * Démo (ADR 0344, 0544) : une conseillère fictive en place depuis six mois, dossier complet, badge
 * obtenu ; elle arrive donc sur « Aujourd'hui », comme un conseiller en activité.
 */
export function demoOnboarding(): OnboardingView {
  const today = parisToday();
  const { start } = demoPortfolio();
  return onboardingView(
    {
      emploi: "independant",
      contrat_depose_le: addDays(start, -9),
      contrat_signe_le: addDays(start, -7),
      contrat: true,
      rsac_numero: DEMO_RSAC,
      rsac_greffe: "Nice",
      // À renouveler tous les six mois : celle-ci l'a été à mi-parcours.
      urssaf_deposee_le: addDays(today, -80),
      rib_depose_le: demoRibDate(),
      ecran_installe_le: addDays(start, -3),
      badge_vu_le: addDays(start, -1),
      rappels: true,
      push: true,
      facturation: true,
      modules: { menao: 5, parcours: 5, objections: 4, offre: 5, regles: 4 },
      meilleur_entrainement: 18,
      premier_prospect: true,
    },
    today,
  );
}
