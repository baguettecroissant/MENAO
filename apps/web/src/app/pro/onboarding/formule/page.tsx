import { GuideStepBar } from "@/components/pro/guide-step-bar";
import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { PlanStep } from "./plan-step";

export default async function PlanStepPage({ searchParams }: PageProps<"/pro/onboarding/formule">) {
  const params = await searchParams;
  // Artisan validé : « Ma formule » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("formule", params);
  return (
    <>
      <PlanStep params={params} settings={false} />
      {/* Parcours guidé (ADR 0376) : continuer, ou remettre l'étape à plus tard. */}
      <GuideStepBar step="formule" />
    </>
  );
}
