import type { Metadata } from "next";
import { ZoneStep } from "@/app/pro/onboarding/zone/zone-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.hub.rows.zone;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Zone d'intervention » de « Mon entreprise » (F-332, ADR 0515). */
export default function CompanyZonePage() {
  return (
    <SettingsFrame back="company" title={title} lead={fr.pro.onboarding.stepPages.zone?.lead}>
      <ZoneStep />
    </SettingsFrame>
  );
}
