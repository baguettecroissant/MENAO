import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { loadCompanyView } from "@/lib/artisan/company-view";
import { COMPANY_KEY } from "@/lib/artisan/menu-queries";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.company.title} — MENAO` };

/**
 * « Mon entreprise » (lot 104, F-249, ADR 0447), à la place de « Mon profil » : l'entreprise,
 * son activité, son dossier, ses paiements, sa formule et son équipe. L'écran est affiché par le
 * navigateur (ADR 0413) ; le serveur envoie ses données au cache.
 */
export default function CompanyPage() {
  return <Seed queryKey={COMPANY_KEY} seed={loadCompanyView()} />;
}
