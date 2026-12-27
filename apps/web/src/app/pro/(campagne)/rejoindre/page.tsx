import { CircleCheck, ShieldCheck } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { CallbackIconLink } from "@/components/pro-landing/callback-link";
import { CampaignSignupLink } from "@/components/pro-landing/campaign-trade-picker";
import { Commission } from "@/components/pro-landing/commission";
import { FINAL_BUTTON, FinalScene } from "@/components/pro-landing/final-scene";
import { Headline } from "@/components/pro-landing/headline";
import { Proofs } from "@/components/pro-landing/pains";
import { ProAssistant } from "@/components/pro-landing/pro-assistant";
import { FaqSection } from "@/components/site-decors/faq-section";
import { JoinHead } from "@/components/site-decors/join/join-head";
import { FEATURE_SHOTS } from "@/components/site-decors/pro/shots";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import { loadPricing, proObjections } from "@/lib/site/pro-plans";
import { frenchSpacing } from "@/lib/site/typography";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.pro.landing;
const c = t.campaign;
/** Une photo par avantage : la demande lue à la pause, le devis dicté, l'acompte, l'appel manqué. */
const BENEFIT_SHOTS = [
  "facturation",
  "logiciel-devis",
  "acompte-en-ligne",
  "secretaire-telephonique",
] as const;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
// Montant de l'abonnement Base si la table des formules n'est pas lisible (150 € HT, ADR 0010).
const BASE_FALLBACK_CENTS = 15000;

export const metadata: Metadata = {
  title: `${c.metaTitle} — MENAO`,
  description: c.metaDescription,
  // Page de campagne : même contenu que /pro, hors des résultats de recherche (ADR 0266).
  robots: { index: false, follow: true },
  alternates: { canonical: "/pro" },
  ...sharedAs("pro"),
};

export const revalidate = 3600;

/**
 * Page d'atterrissage des campagnes (lot 20, ADR 0266) : publicités, QR codes des flyers, liens des
 * commerciaux et des partenaires (/p/<code>/pro). Une seule action, s'inscrire : le métier se
 * choisit dès le bandeau, puis l'inscription reprend à l'étape suivante.
 */
export default async function CampaignPage() {
  const [{ pricingPlans, baseCents }, trades] = await Promise.all([
    loadPricing(),
    mustRead(() =>
      createPublicClient()
        .from("trades")
        .select("code, label")
        .eq("active", true)
        .order("sort_order"),
    ),
  ]);
  const objections = proObjections().slice(0, 4);
  const base = pricingPlans.find((plan) => plan.ouverte) ?? pricingPlans[0];
  const premium = pricingPlans.find((plan) => plan.code === "premium");
  const entreprise = pricingPlans.find((plan) => plan.code === "entreprise");

  return (
    <main className="sd-main !mt-0 flex-1">
      <JoinHead trades={trades ?? []} />

      <div className="sd-sheet">
        <Proofs />
        <div className="pt-20 lg:pt-32">
          <Commission subscriptionCents={baseCents ?? BASE_FALLBACK_CENTS} />
        </div>

        <section aria-labelledby="rejoindre-outil" className="py-20 lg:py-36">
          <div className="sd-wrap">
            <Headline id="rejoindre-outil" title={t.features.title} />
          </div>
          <ul
            aria-labelledby="rejoindre-outil"
            tabIndex={0}
            className="tc-list"
            data-count={c.benefits.length}
          >
            {c.benefits.map((benefit, i) => (
              <li key={benefit.title} className="tc-card">
                <span className="tc-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
                  <img
                    src={FEATURE_SHOTS[BENEFIT_SHOTS[i]!].card.src}
                    alt=""
                    width={880}
                    height={1100}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <h3 className="tc-title">{frenchSpacing(benefit.title)}</h3>
                <p className="text-pretty text-label">{frenchSpacing(benefit.text)}</p>
              </li>
            ))}
          </ul>
        </section>

        {base && (
          <section
            aria-label={t.plansTitle}
            className="bg-primary-soft px-4 py-14 sm:px-6 sm:py-20"
          >
            <div className="mx-auto grid max-w-6xl items-center gap-8 rounded-hero bg-surface p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-10">
              <div className="flex flex-col gap-3.5">
                <span className="inline-flex items-center gap-1.5 self-start rounded-pill bg-success-soft px-3 py-1 text-sm font-semibold text-success">
                  <CircleCheck aria-hidden="true" className="size-4" />
                  {t.trial}
                </span>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold text-label">{c.priceFrom}</span>
                  <span className="font-display text-[3rem] leading-none font-bold tracking-tight whitespace-nowrap sm:text-[3.75rem]">
                    {euros.format(base.monthlyCents / 100)}
                  </span>
                  <span className="text-label">{c.priceUnit(base.nom)}</span>
                </p>
                {premium && entreprise && (
                  <p className="text-pretty text-label">
                    {c.priceOthers(
                      euros.format(premium.monthlyCents / 100),
                      euros.format(entreprise.monthlyCents / 100),
                    )}
                  </p>
                )}
                <Link
                  href={"/pro/formules" as Route}
                  className={`self-start rounded-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
                >
                  {t.plansCompare}
                </Link>
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex gap-3.5 rounded-2xl bg-success-soft p-4">
                  <ShieldCheck aria-hidden="true" className="size-6 shrink-0 text-success" />
                  <div className="flex flex-col gap-0.5">
                    <p className="font-bold text-success">{t.engagement.trial.title}</p>
                    <p className="text-sm text-label">{t.engagement.trial.text}</p>
                  </div>
                </div>
                <CampaignSignupLink />
              </div>
            </div>
          </section>
        )}

        <FaqSection
          id="rejoindre-faq"
          title={t.plansPage.faqTitle}
          items={objections}
          structured={false}
        />
      </div>

      <FinalScene
        id="rejoindre-final"
        action={<CampaignSignupLink arrow className={FINAL_BUTTON} />}
      />

      <footer className="bg-foreground pb-24 text-sm text-white/75 lg:pb-0">
        <div className="sd-wrap flex flex-col gap-3 py-6 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} MENAO</span>
          <nav aria-label={fr.footer.legal} className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/mentions-legales" className="hover:text-white">
              {fr.footer.legalNotice}
            </Link>
            <Link href="/cgu-professionnels" className="hover:text-white">
              {fr.footer.termsPro}
            </Link>
            <Link href="/confidentialite-professionnels" className="hover:text-white">
              {fr.footer.privacy}
            </Link>
          </nav>
        </div>
      </footer>

      {/* Téléphone : l'inscription toujours à portée de pouce. */}
      <div
        data-dock
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
      >
        <CampaignSignupLink block />
        <CallbackIconLink />
      </div>
      <ProAssistant />
    </main>
  );
}
