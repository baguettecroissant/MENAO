import type { Metadata } from "next";
import { InsurerRequestStep } from "@/app/pro/onboarding/documents/assureur/insurer-request-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

export const metadata: Metadata = { title: `${fr.pro.onboarding.help.insurer.title} — MENAO` };

/** Message prêt pour l'assureur, depuis « Documents » de « Mon entreprise » (F-332, ADR 0515). */
export default async function CompanyInsurerRequestPage({
  searchParams,
}: PageProps<"/pro/entreprise/documents/assureur">) {
  const { type } = await searchParams;
  return (
    <SettingsFrame>
      <InsurerRequestStep type={type} settings />
    </SettingsFrame>
  );
}
