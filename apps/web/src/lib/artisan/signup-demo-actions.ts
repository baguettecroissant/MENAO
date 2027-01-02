"use server";

import {
  chooseSignupDemoPlan,
  fillSignupDemo,
  isGuideStepKey,
  type GuideStepKey,
} from "@menao/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";
import { getOnboardingContext } from "./context";
import { nextStepPath } from "./guide";
import { writeSignupDemo } from "./signup-demo";

/**
 * Actions de l'inscription de démonstration (F-339, ADR 0522) : elles ne changent que le cookie de
 * la démonstration. Sans démonstration ouverte (un artisan, par exemple), rien ne se passe.
 */
async function openDemo(step: GuideStepKey) {
  const context = await getOnboardingContext();
  if (!context.demo || !isGuideStepKey(step)) redirect("/pro/onboarding" as AnyRoute);
  return { context, demo: context.demo };
}

const refresh = () => revalidatePath("/pro/onboarding", "layout");

/** « Remplir avec l'exemple » : l'étape se remplit, l'écran reste affiché. */
export async function fillDemoStep(step: GuideStepKey): Promise<void> {
  const { demo } = await openDemo(step);
  await writeSignupDemo(fillSignupDemo(demo, step));
  refresh();
}

/** Étape remplie, puis la suivante : le « Enregistrer et continuer » de la démonstration. */
export async function continueDemoStep(step: GuideStepKey): Promise<void> {
  const { context, demo } = await openDemo(step);
  await writeSignupDemo(fillSignupDemo(demo, step));
  refresh();
  // Le contexte d'avant suffit : seules les étapes d'après comptent.
  redirect(nextStepPath(context, step));
}

/** « Voici vos tarifs » (F-503) : la formule et le rythme choisis restent cochés pour la suite. */
export async function chooseDemoRate(choice: {
  plan: string | null;
  period: string | null;
}): Promise<void> {
  const { context, demo } = await openDemo("tarifs");
  await writeSignupDemo(
    fillSignupDemo(chooseSignupDemoPlan(demo, { ...choice, method: demo.method }), "tarifs"),
  );
  refresh();
  redirect(nextStepPath(context, "tarifs"));
}

/** Formule, rythme et moyen de paiement choisis : le contrat les reprend. */
export async function chooseDemoPlan(choice: {
  plan: string | null;
  period: string | null;
  method: string | null;
}): Promise<void> {
  const { demo } = await openDemo("formule");
  await writeSignupDemo(chooseSignupDemoPlan(demo, choice));
  refresh();
  redirect("/pro/onboarding/formule/contrat" as AnyRoute);
}
