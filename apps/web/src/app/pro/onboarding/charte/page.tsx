import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import "@/components/pro/dossier/charter.css";
import { CharterStep } from "./charter-step";

export default async function CharterPage({
  searchParams,
}: {
  searchParams: Promise<{ relire?: string }>;
}) {
  const params = await searchParams;
  // Artisan validé : « Charte qualité » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("charte", params);
  return <CharterStep relire={params.relire} settings={false} />;
}
