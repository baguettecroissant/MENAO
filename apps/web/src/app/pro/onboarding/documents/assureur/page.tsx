import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { InsurerRequestStep } from "./insurer-request-step";

export default async function InsurerRequestPage({
  searchParams,
}: PageProps<"/pro/onboarding/documents/assureur">) {
  const params = await searchParams;
  // Artisan validé : dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("documents", params, "/assureur");
  return <InsurerRequestStep type={params.type} settings={false} />;
}
