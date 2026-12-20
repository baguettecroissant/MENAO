import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { TradesStep } from "./trades-step";

export default async function TradesStepPage({
  searchParams,
}: {
  searchParams: Promise<{ rge?: string }>;
}) {
  const params = await searchParams;
  // Artisan validé : « Métiers et certifications » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("metiers", params);
  return <TradesStep rge={params.rge} />;
}
