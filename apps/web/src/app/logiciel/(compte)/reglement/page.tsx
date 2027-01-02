import {
  SOFTWARE_OPENING_PATH,
  parseSoftwareOffer,
  roleFromAppMetadata,
  softwareCentsWithVat,
  softwareMonthlyCents,
} from "@menao/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmbeddedCheckout } from "@/app/pro/onboarding/formule/reglement/embedded-checkout";
import { SignupFrame } from "@/components/pro/signup/signup-frame";
import { StepTitle } from "@/components/pro/signup/signup-ui";
import { Alert, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { startSoftwareCheckout } from "@/lib/artisan/software-billing";
import { formatEuros } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

const t = fr.pro.software.opening;

export const metadata: Metadata = { title: `${t.payTitle} — MENAO`, robots: { index: false } };

/**
 * Carte du logiciel seul (F-515), sans quitter MENAO : le formulaire est celui de Stripe, MENAO ne
 * voit pas la carte. Toujours ouverte par un chargement complet, pour ses en-têtes de sécurité.
 */
export default async function SoftwareCheckoutPage({
  searchParams,
}: PageProps<"/logiciel/reglement">) {
  const params = await searchParams;
  const chosen = typeof params.options === "string" ? params.options.split(",") : [];
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect(`/connexion?next=${SOFTWARE_OPENING_PATH}`);
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role !== "artisan" && role !== "artisan_en_attente")
    redirect(SOFTWARE_OPENING_PATH as AnyRoute);

  const [checkout, value] = await Promise.all([
    startSoftwareCheckout(supabase, chosen),
    mustRead(() => supabase.rpc("software_offer")),
  ]);
  if (checkout.status === "already_subscribed") {
    redirect(`/auth/rafraichir?next=${SOFTWARE_OPENING_PATH}` as AnyRoute);
  }
  const offer = parseSoftwareOffer(value);
  const month = offer
    ? softwareMonthlyCents({
        priceCents: offer.priceCents,
        options: offer.options.map((o) => ({ ...o, chosen: chosen.includes(o.code) })),
      })
    : 0;
  return (
    <SignupFrame scene="key">
      <StepTitle
        title={t.payTitle}
        lead={t.payLead(formatEuros(softwareCentsWithVat(month)), formatEuros(month))}
      />
      {checkout.clientSecret && checkout.publishableKey ? (
        <EmbeddedCheckout
          clientSecret={checkout.clientSecret}
          publishableKey={checkout.publishableKey}
        />
      ) : (
        <Alert tone="error">
          <span className="flex flex-col gap-2">
            <span>{t.errors[checkout.status as keyof typeof t.errors] ?? t.errors.other}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {checkout.status === "siret_unverified" && (
                <TextLink href="/pro/onboarding/entreprise">{t.fixCompany}</TextLink>
              )}
              <TextLink href="/contact">{t.contact}</TextLink>
            </span>
          </span>
        </Alert>
      )}
      <p className="text-sm">
        <TextLink href={SOFTWARE_OPENING_PATH as AnyRoute}>{t.changeOptions}</TextLink>
      </p>
    </SignupFrame>
  );
}
