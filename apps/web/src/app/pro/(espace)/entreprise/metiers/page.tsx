import type { Metadata } from "next";
import { TradesStep } from "@/app/pro/onboarding/metiers/trades-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.hub.rows.trades;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Métiers et certifications » de « Mon entreprise » (F-332, ADR 0515). */
export default async function CompanyTradesPage({
  searchParams,
}: PageProps<"/pro/entreprise/metiers">) {
  const { rge } = await searchParams;
  return (
    <SettingsFrame back="company" title={title} lead={fr.pro.onboarding.stepPages.metiers?.lead}>
      <TradesStep rge={typeof rge === "string" ? rge : undefined} />
    </SettingsFrame>
  );
}
