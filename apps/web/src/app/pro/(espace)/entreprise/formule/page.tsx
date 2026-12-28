import type { Metadata } from "next";
import { PlanStep } from "@/app/pro/onboarding/formule/plan-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.company.planTeam.planNone;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Ma formule » de « Mon entreprise » (F-332, ADR 0515) : abonnement, minutes, factures MENAO. */
export default async function CompanyPlanPage({
  searchParams,
}: PageProps<"/pro/entreprise/formule">) {
  const params = await searchParams;
  return (
    <SettingsFrame back="company" title={title}>
      <PlanStep params={params} settings />
    </SettingsFrame>
  );
}
