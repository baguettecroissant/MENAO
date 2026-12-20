import type { Route } from "next";
import { redirect } from "next/navigation";
import { getOnboardingContext } from "@/lib/artisan/context";
import { inCompanySettings } from "@/lib/artisan/settings-paths";
import { standOutProps } from "@/lib/artisan/stand-out";
import { InscriptionPath } from "./inscription-path";

/**
 * « Mon inscription » (ADR 0376) : un seul parcours jusqu'à la mise en ligne. Une fois l'artisan
 * validé, l'ancien « Mon dossier » faisait doublon avec « Mon entreprise », où tout se règle
 * désormais (F-332, ADR 0515) : on y renvoie.
 */
export default async function OnboardingIndexPage() {
  const context = await getOnboardingContext();
  if (inCompanySettings(context.artisan.status)) redirect("/pro/entreprise" as Route);
  return <InscriptionPath context={context} standOut={await standOutProps(context)} />;
}
