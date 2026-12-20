import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { ZoneStep } from "./zone-step";

export default async function ZoneStepPage() {
  // Artisan validé : « Zone d'intervention » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("zone");
  return <ZoneStep />;
}
