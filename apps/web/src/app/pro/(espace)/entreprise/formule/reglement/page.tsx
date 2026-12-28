import type { Metadata } from "next";
import { CheckoutStep } from "@/app/pro/onboarding/formule/reglement/checkout-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.company.planTeam.planNone;

export const metadata: Metadata = { title: `${title} — MENAO` };

/**
 * IBAN ou carte de l'abonnement, depuis « Ma formule » (F-336, ADR 0519). Toujours chargée en
 * entier : ses en-têtes autorisent Stripe (next.config, ADR 0215).
 */
export default async function CompanyCheckoutPage({
  searchParams,
}: PageProps<"/pro/entreprise/formule/reglement">) {
  const params = await searchParams;
  return (
    <SettingsFrame back="company" title={title}>
      <CheckoutStep session={params.session} settings />
    </SettingsFrame>
  );
}
