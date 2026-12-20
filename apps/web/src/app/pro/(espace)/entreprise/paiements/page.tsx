import type { Metadata } from "next";
import { PaymentsStep } from "@/app/pro/onboarding/paiements/payments-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.company.money.online;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Paiement en ligne » de « Mon entreprise » (F-332, ADR 0515) : le compte Stripe. */
export default async function CompanyPaymentsPage({
  searchParams,
}: PageProps<"/pro/entreprise/paiements">) {
  const params = await searchParams;
  return (
    <SettingsFrame back="company" title={title}>
      <PaymentsStep params={params} settings />
    </SettingsFrame>
  );
}
