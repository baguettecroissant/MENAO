import type { Metadata } from "next";
import { CompanyStep } from "@/app/pro/onboarding/entreprise/company-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.hub.rows.company;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Entreprise et SIRET » de « Mon entreprise » (F-332, ADR 0515) : même contenu que l'étape. */
export default function CompanyIdentityPage() {
  return (
    <SettingsFrame back="company" title={title} lead={fr.pro.onboarding.stepPages.entreprise?.lead}>
      <CompanyStep settings />
    </SettingsFrame>
  );
}
