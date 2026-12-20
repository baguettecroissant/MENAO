import type { Metadata } from "next";
import { StopSubscriptionStep } from "@/app/pro/onboarding/formule/arreter/stop-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

export const metadata: Metadata = { title: `${fr.pro.onboarding.plans.stop.title} — MENAO` };

/** Arrêter mon abonnement, depuis « Ma formule » de « Mon entreprise » (F-332, ADR 0515). */
export default function CompanyStopSubscriptionPage() {
  return (
    <SettingsFrame>
      <StopSubscriptionStep settings />
    </SettingsFrame>
  );
}
