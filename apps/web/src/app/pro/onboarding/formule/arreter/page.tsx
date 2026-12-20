import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { StopSubscriptionStep } from "./stop-step";

export const metadata: Metadata = { title: `${fr.pro.onboarding.plans.stop.title} — MENAO` };

export default async function StopSubscriptionPage() {
  // Artisan validé : dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("formule", undefined, "/arreter");
  return <StopSubscriptionStep settings={false} />;
}
