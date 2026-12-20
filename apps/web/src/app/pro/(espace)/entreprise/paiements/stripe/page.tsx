import type { Metadata } from "next";
import { ConnectStripeStep } from "@/app/pro/onboarding/paiements/stripe/connect-stripe-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.company.money.online;

export const metadata: Metadata = { title: `${title} — MENAO` };

/**
 * Formulaire Stripe intégré, depuis « Mon entreprise » (F-332, ADR 0515). Toujours chargé en
 * entier : ses en-têtes autorisent Stripe (next.config, ADR 0215).
 */
export default function CompanyConnectStripePage() {
  return (
    <SettingsFrame back="company" title={title}>
      <ConnectStripeStep settings />
    </SettingsFrame>
  );
}
