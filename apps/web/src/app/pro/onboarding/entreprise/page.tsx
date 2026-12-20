import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { CompanyStep } from "./company-step";

export default async function CompanyStepPage() {
  // Artisan validé : « Entreprise et SIRET » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("entreprise");
  return <CompanyStep settings={false} />;
}
