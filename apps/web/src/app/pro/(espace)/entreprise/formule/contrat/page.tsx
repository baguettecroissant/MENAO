import type { Metadata } from "next";
import { ContractStep } from "@/app/pro/onboarding/formule/contrat/contract-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.company.planTeam.planNone;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** Contrat d'abonnement à lire et à signer, depuis « Ma formule » (F-337, ADR 0520). */
export default async function CompanyContractPage({
  searchParams,
}: PageProps<"/pro/entreprise/formule/contrat">) {
  return (
    <SettingsFrame back="company" title={title}>
      <ContractStep params={await searchParams} settings />
    </SettingsFrame>
  );
}
