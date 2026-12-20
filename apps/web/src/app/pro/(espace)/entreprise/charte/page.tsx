import type { Metadata } from "next";
import { CharterStep } from "@/app/pro/onboarding/charte/charter-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.hub.rows.charter;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Charte qualité » de « Mon entreprise » (F-332, ADR 0515) : la charte signée, à relire. */
export default async function CompanyCharterPage({
  searchParams,
}: PageProps<"/pro/entreprise/charte">) {
  const { relire } = await searchParams;
  return (
    <SettingsFrame back="company" title={title}>
      <CharterStep relire={typeof relire === "string" ? relire : undefined} settings />
    </SettingsFrame>
  );
}
