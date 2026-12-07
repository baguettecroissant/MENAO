import {
  companyDocumentLines,
  exampleHubFacts,
  exampleProfile,
  insuranceUpToDate,
  profileHubStatuses,
} from "@menao/core";
import type { Metadata } from "next";
import { CompanyView } from "@/components/pro/company-view";
import { fr } from "@/i18n/fr";
import { requireExampleViewer } from "@/lib/artisan/examples";
import { hubStatusTexts } from "@/lib/artisan/profile-hub";

export const metadata: Metadata = { title: `${fr.pro.company.title} — MENAO` };

/**
 * « Mon entreprise » d'exemple (ADR 0184, lot 104 ADR 0447) : dossier complet et vérifié, au nom
 * de l'artisan. Ni formule ni équipe : rien à montrer qui ne soit pas le sien.
 */
export default async function ExampleCompanyPage() {
  const { account } = await requireExampleViewer();
  const now = new Date();
  const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || null;
  const profile = exampleProfile(name, now);
  const facts = exampleHubFacts(now);
  const statuses = hubStatusTexts(profileHubStatuses(facts, now));
  const documents = companyDocumentLines(facts.documents, {
    decennaleExempt: false,
    registryVerified: true,
    today: now,
  });
  return (
    <CompanyView
      example
      company={{
        name: profile.company_name ?? profile.display_name,
        owner: name,
        legalForm: null,
        city: profile.zone.city,
        siret: null,
        logoUrl: null,
        verified: true,
        insured: insuranceUpToDate(documents),
        planName: null,
        canEditLogo: false,
        renewal: null,
        activity: { company: statuses.company, trades: statuses.trades, zone: statuses.zone },
        documents,
        charter: statuses.charter,
        payments: statuses.payments,
        moneySettings: false,
        plan: null,
        team: null,
        welcomeGift: null,
      }}
    />
  );
}
