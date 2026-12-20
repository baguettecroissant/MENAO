import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { DocumentsStep } from "./documents-step";

export default async function DocumentsStepPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  // Artisan validé : « Documents » dans « Mon entreprise », `?type=` gardé (F-332, ADR 0515).
  await redirectToSettings("documents", params);
  return <DocumentsStep only={params.type} settings={false} />;
}
