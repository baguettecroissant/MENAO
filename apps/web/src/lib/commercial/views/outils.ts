import "server-only";
import { parseMyLaunchPlan } from "@menao/validation";
import { demoOnboarding, getOnboarding } from "../onboarding";
import { hotContactCount, parseChallenge } from "../team";
import type { CommercialLoader, CommercialSpace } from "./types";

/**
 * Vue « Outils » de l'espace commercial (F-506 ; rubrique de l'ADR 0427) : les tuiles de l'équipe qui
 * ont quelque chose à montrer, et l'état de « Bien démarrer » et de la facturation.
 */
async function outils(space: CommercialSpace) {
  if (!space.active) return { shown: [], onboarding: null };
  const [{ data: hotRows }, { data: announcements }, { data: challenge }, plan, onboarding] =
    await Promise.all([
      space.supabase.rpc("commercial_hot_contacts"),
      space.supabase.rpc("commercial_announcements"),
      space.supabase.rpc("commercial_current_challenge"),
      space.supabase.rpc("my_launch_plan"),
      space.demo ? Promise.resolve(demoOnboarding()) : getOnboarding(space.supabase),
    ]);
  const parsedPlan = plan.error ? null : parseMyLaunchPlan(plan.data);
  const shown: Record<string, boolean> = {
    hot: hotContactCount(hotRows) > 0,
    announcements: Array.isArray(announcements) && announcements.length > 0,
    challenge: parseChallenge(challenge) !== null,
    planning: Boolean(parsedPlan?.member),
  };
  return {
    shown: Object.keys(shown).filter((key) => shown[key]),
    onboarding: onboarding && {
      ready: onboarding.ready,
      done: onboarding.progress.done,
      total: onboarding.progress.total,
      billingDone: onboarding.raw.billingDone,
    },
  };
}

export const outilsLoaders = { outils } satisfies Record<string, CommercialLoader>;
