import { redirect } from "next/navigation";
import { getOnboardingContext, type OnboardingContext } from "@/lib/artisan/context";
import { readYearlyChoice } from "@/lib/artisan/plan-rhythm";
import { inCompanySettings } from "@/lib/artisan/settings-paths";
import { standOutProps } from "@/lib/artisan/stand-out";
import { paymentsOpen } from "@/lib/launch";
import type { AnyRoute } from "@/lib/route";
import { InscriptionPath } from "./inscription-path";

/**
 * « Mon inscription » (ADR 0376) : un seul parcours jusqu'à la mise en ligne. Une fois l'artisan
 * validé, l'ancien « Mon dossier » faisait doublon avec « Mon entreprise », où tout se règle
 * désormais (F-332, ADR 0515) : on y renvoie.
 */
export default async function OnboardingIndexPage() {
  const context = await getOnboardingContext();
  if (inCompanySettings(context.artisan.status)) redirect("/pro/entreprise" as AnyRoute);
  const [standOut, plan] = await Promise.all([standOutProps(context), chosenPlan(context)]);
  return <InscriptionPath context={context} standOut={standOut} plan={plan} />;
}

/** Formule choisie avec les tarifs, rappelée sur la ligne « Votre abonnement » (F-507). */
async function chosenPlan({ supabase, artisan, subscription, demo }: OnboardingContext) {
  // Démonstration : une formule y est toujours posée, seule l'étape remplie compte.
  const code = demo && !demo.filled.includes("tarifs") ? null : artisan.plan_choisi;
  if (!code || subscription || !paymentsOpen) return null;
  const [{ data }, yearly] = await Promise.all([
    supabase.from("plans").select("nom").eq("code", code).eq("ouverte", true).maybeSingle(),
    demo ? demo.period === "annuel" : readYearlyChoice(),
  ]);
  return data ? { name: data.nom, yearly } : null;
}
