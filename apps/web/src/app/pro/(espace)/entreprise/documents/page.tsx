import type { Metadata } from "next";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";
import { CompanyPapers } from "./company-papers";

const title = fr.pro.company.papers.title;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Mes papiers » de « Mon entreprise » (F-332, F-454) ; `?type=` : la pièce déjà ouverte. */
export default async function CompanyDocumentsPage({
  searchParams,
}: PageProps<"/pro/entreprise/documents">) {
  const { type } = await searchParams;
  return (
    <SettingsFrame back="company" title={title} renewals={false}>
      <CompanyPapers type={typeof type === "string" ? type : undefined} />
    </SettingsFrame>
  );
}
