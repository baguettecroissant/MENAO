import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { ContractStep } from "./contract-step";

export default async function ContractPage({
  searchParams,
}: PageProps<"/pro/onboarding/formule/contrat">) {
  const params = await searchParams;
  await redirectToSettings("formule", params, "/contrat");
  return <ContractStep params={params} settings={false} />;
}
