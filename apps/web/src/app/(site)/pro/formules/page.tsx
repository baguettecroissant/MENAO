import type { Metadata } from "next";
import { CallbackIconLink } from "@/components/pro-landing/callback-link";
import { PaybackCalculator } from "@/components/pro-landing/payback-calculator";
import { PlanComparisonTable } from "@/components/pro-landing/plan-comparison";
import { PLANS_WALL } from "@/components/pro-landing/plans/wall";
import { PricingPlans } from "@/components/pro-landing/pricing-plans";
import { ProAssistant } from "@/components/pro-landing/pro-assistant";
import { FaqSection } from "@/components/site-decors/faq-section";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { FinalScene } from "@/components/pro-landing/final-scene";
import { FITTING } from "@/components/site-decors/shots";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import { loadPricing, proObjections } from "@/lib/site/pro-plans";

const t = fr.pro.landing;
const p = t.plansPage;

export const metadata: Metadata = {
  title: `${p.metaTitle} — MENAO`,
  description: p.metaDescription,
  alternates: { canonical: "/pro/formules" },
  ...sharedAs("formules", "/pro/formules"),
};

// Formules lues en base (tables plans et plan_features), page régénérée toutes les heures.
export const revalidate = 3600;

/**
 * Formules de l'Espace Pro (lot 19, ADR 0265) : les trois formules au mois ou à l'année, la
 * garantie de l'engagement, le calculateur de rentabilité, le comparatif (avec les assistants IA),
 * les objections et l'appel final. Page à partager par les commerciaux.
 * Décor (F-348) : un mur au soleil, l'établi, le mur du soir, puis le détail sur papier.
 */
export default async function PlansPage() {
  const { pricingPlans, comparison, facts, offer } = await loadPricing();
  const objections = proObjections();

  return (
    <main className="sd-main">
      <SceneHero
        id="formules-title"
        size="short"
        title={t.plansTitle}
        subtitle={t.plansSubtitle}
        breadcrumbs={[
          { label: fr.site.home, href: "/" },
          { label: fr.nav.pro, href: "/pro" },
          { label: p.breadcrumb },
        ]}
        shot={FITTING.shot}
        drawing={FITTING.drawing}
        wall={FITTING.wall}
        wideAt="50% 16%"
        tallAt="50% 66%"
        height="min(39vw, 62svh)"
      />

      <div className="sd-sheet">
        {pricingPlans.length > 0 && (
          <section aria-label={t.plansTitle}>
            <SunnyWall color={PLANS_WALL} className="fo-wall">
              <div className="pl-grow fo-stack">
                <PricingPlans plans={pricingPlans} offer={offer} priced={false} />
              </div>
            </SunnyWall>
          </section>
        )}

        <PaybackCalculator id="formules-calculateur" plans={pricingPlans.slice(0, 1)} />

        {comparison.length > 0 && (
          <section id="comparatif" aria-label={t.compare.title}>
            <PlanComparisonTable
              plans={pricingPlans}
              comparison={comparison}
              facts={facts}
              priced={false}
            />
          </section>
        )}

        <FaqSection id="formules-faq" title={p.faqTitle} items={objections}>
          <TextLink href="/pro/faq">{fr.pro.faqPage.seeAll}</TextLink>
        </FaqSection>
      </div>

      <FinalScene id="formules-final" />

      {/* Téléphone : l'inscription toujours à portée de pouce (ADR 0265). */}
      <div
        data-dock
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
      >
        <ButtonLink href="/pro/inscription" size="lg" block>
          {t.entry.see}
        </ButtonLink>
        <CallbackIconLink />
      </div>
      <ProAssistant />
    </main>
  );
}
