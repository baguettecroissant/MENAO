import type { Metadata } from "next";
import { DocumentsStep } from "@/app/pro/onboarding/documents/documents-step";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";

const title = fr.pro.hub.rows.documents;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Documents » de « Mon entreprise » (F-332, ADR 0515) : renouvellements ; `?type=` : une pièce. */
export default async function CompanyDocumentsPage({
  searchParams,
}: PageProps<"/pro/entreprise/documents">) {
  const { type } = await searchParams;
  return (
    <SettingsFrame back="company" title={title}>
      <DocumentsStep only={typeof type === "string" ? type : undefined} settings />
    </SettingsFrame>
  );
}
