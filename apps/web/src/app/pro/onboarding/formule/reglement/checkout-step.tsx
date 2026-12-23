import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HelpVideo } from "@/components/pro/help-video";
import { DemoBankDetails } from "@/components/pro/signup-demo/demo-payment";
import { Alert, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { loadCheckoutSession } from "@/lib/artisan/actions";
import { getOnboardingContext } from "@/lib/artisan/context";
import { stepHref } from "@/lib/artisan/settings-paths";
import { getFreeMonthsCalendar, paymentsOpen } from "@/lib/launch";
import { CheckoutSteps, FreeMonthsBanner } from "../free-months";
import { EmbeddedCheckout } from "./embedded-checkout";

const t = fr.pro.onboarding.plans.checkout;

/**
 * IBAN ou carte, sans quitter MENAO (F-336, ADR 0519) : le formulaire de Stripe sous l'encadré
 * « 2 mois gratuits ». MENAO ne voit ni l'IBAN ni la carte.
 */
export async function CheckoutStep({ session, settings }: { session: unknown; settings: boolean }) {
  const { subscription, demo } = await getOnboardingContext();
  // Inscription de démonstration (ADR 0522) : IBAN d'exemple, le formulaire de Stripe reste fermé.
  if (demo) return <DemoBankDetails method={demo.method} />;
  const back = stepHref("formule", settings);
  if (subscription || !paymentsOpen || typeof session !== "string") redirect(back);
  const [checkout, calendar] = await Promise.all([
    loadCheckoutSession(session),
    getFreeMonthsCalendar(),
  ]);
  if (checkout.complete) redirect(stepHref("formule", settings, "?paiement=ok"));
  return (
    <div className="flex flex-col gap-6">
      {!settings && (
        <div className="max-w-md">
          <HelpVideo id="v14-iban" />
        </div>
      )}
      <CheckoutSteps current={3} />
      <FreeMonthsBanner opening={calendar?.opening ?? null} />
      <section
        aria-labelledby="coordonnees"
        className="mx-auto flex w-full max-w-2xl flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <h2 id="coordonnees" className="text-[1.0625rem] font-bold tracking-tight">
            {t.detailsTitle}
          </h2>
          <p className="text-sm text-label">{t.detailsLead}</p>
        </div>
        {checkout.clientSecret && checkout.publishableKey ? (
          <EmbeddedCheckout
            clientSecret={checkout.clientSecret}
            publishableKey={checkout.publishableKey}
          />
        ) : (
          <Alert tone="error">{checkout.error}</Alert>
        )}
        <Link
          href={back as Route}
          className={`self-start rounded-sm text-sm font-semibold text-muted-foreground underline hover:text-foreground ${focusRing}`}
        >
          {t.changePlan}
        </Link>
      </section>
    </div>
  );
}
