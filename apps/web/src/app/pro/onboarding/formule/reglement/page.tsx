import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { CheckoutStep } from "./checkout-step";

/** Toujours chargée en entier : ses en-têtes autorisent Stripe (next.config, ADR 0215, ADR 0519). */
export default async function CheckoutPage({
  searchParams,
}: PageProps<"/pro/onboarding/formule/reglement">) {
  const params = await searchParams;
  await redirectToSettings("formule", params, "/reglement");
  return <CheckoutStep session={params.session} settings={false} />;
}
