import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { ConnectStripeStep } from "./connect-stripe-step";

export default async function ConnectStripePage() {
  // Artisan validé : dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("paiements", undefined, "/stripe");
  return <ConnectStripeStep settings={false} />;
}
