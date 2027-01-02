import { planChoiceOpen } from "@menao/core";
import { redirect } from "next/navigation";
import { PlanReveal } from "@/components/pro/signup/plan-reveal";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { suiteHref } from "@/lib/artisan/guide";
import { readYearlyChoice } from "@/lib/artisan/plan-rhythm";
import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { paymentsOpen } from "@/lib/launch";
import type { AnyRoute } from "@/lib/route";
import { loadRates } from "@/lib/site/pro-plans";

/**
 * « Voici vos tarifs » (F-503, ADR 0662) : juste après la création du compte et avant tout document,
 * les trois prix, que le site public ne donne pas. Titre et avancement dans l'en-tête du parcours.
 */
export default async function RatesStepPage() {
  // Artisan validé : « Ma formule » dans « Mon entreprise » (F-332, ADR 0515).
  await redirectToSettings("formule");
  const { supabase, artisan, subscription, tradeCodes, demo } = await getOnboardingContext();
  // Déjà abonné, paiements fermés ou dossier arrêté : l'étape « formule » dit où il en est.
  if (subscription || !paymentsOpen || !planChoiceOpen(artisan.status)) {
    redirect("/pro/onboarding/formule" as AnyRoute);
  }
  const [plans, yearly, { data: trades }] = await Promise.all([
    loadRates(),
    demo ? demo.period === "annuel" : readYearlyChoice(),
    supabase
      .from("trades")
      .select("code, label")
      .in("code", tradeCodes.length ? tradeCodes : ["-"])
      .order("sort_order"),
  ]);
  const zone =
    artisan.zone_mode === "rayon" && artisan.base_label && artisan.radius_km
      ? fr.pro.signUp.welcome.zone(artisan.base_label, artisan.radius_km)
      : null;
  const about = [
    artisan.nom_commercial ?? artisan.raison_sociale,
    ...(trades ?? []).slice(0, 2).map((trade) => trade.label),
    zone,
  ].filter(Boolean);

  return (
    <>
      {about.length > 0 && (
        <p className="-mt-3 text-sm font-semibold text-pretty lg:max-w-2xl">{about.join(" · ")}</p>
      )}
      <PlanReveal
        plans={plans}
        chosen={demo?.plan ?? artisan.plan_choisi}
        yearlyChosen={yearly}
        laterHref={suiteHref("tarifs")}
      />
    </>
  );
}
