import { GuideStepBar } from "@/components/pro/guide-step-bar";
import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { PaymentsStep } from "./payments-step";

export default async function PaymentsStepPage({
  searchParams,
}: PageProps<"/pro/onboarding/paiements">) {
  const params = await searchParams;
  // Artisan validé : « Paiement en ligne » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("paiements", params);
  return (
    <>
      <PaymentsStep params={params} settings={false} />
      {/* Parcours guidé (ADR 0376) : continuer, ou remettre l'étape à plus tard. */}
      <GuideStepBar step="paiements" />
    </>
  );
}
