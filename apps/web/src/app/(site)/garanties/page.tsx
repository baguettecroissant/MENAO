import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Headline } from "@/components/pro-landing/headline";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { CheckList } from "@/components/site-decors/check-list";
import { PageClosing } from "@/components/site-decors/page-closing";
import { RuleRows } from "@/components/site-decors/rule-rows";
import { NIGHT_DOOR } from "@/components/site-decors/shots";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { Clothesline } from "@/components/site-decors/trust/clothesline";
import { DoorStory } from "@/components/site-decors/trust/door-story";
import { Shutters } from "@/components/site-decors/trust/shutters";
import { StarsWall } from "@/components/site-decors/trust/stars-wall";
import { StripeCard } from "@/components/site-decors/trust/stripe-card";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pages.guarantees;

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/garanties" },
  ...sharedAs("garanties", "/garanties"),
};

/**
 * Garanties & Confiance (F-03) : l'artisan vu par le judas et son dossier qui se coche, l'argent qui
 * va droit chez lui, les avis, les données personnelles, les recours et le classement.
 */
export default function GuaranteesPage() {
  return (
    <main className="sd-main">
      <DoorStory />

      <div className="sd-sheet sd-over">
        {/* Paiements : le trajet de l'argent, ses règles, puis Stripe en quelques mots. */}
        <section aria-labelledby="guarantees-payment-title">
          <span id="guarantees-payment" className="block" />
          <Clothesline />
          <div className="sd-wrap grid gap-10 pt-16 lg:grid-cols-2 lg:gap-20 lg:pt-28">
            <p className="hh-lead max-w-[34em]">{frenchSpacing(t.paymentText)}</p>
            <RuleRows items={t.paymentSteps} />
          </div>
          <div className="px-2 pt-20 sm:px-3 lg:pt-32">
            <StripeCard />
          </div>
        </section>

        {/* Avis vérifiés */}
        <section aria-labelledby="guarantees-reviews" className="pt-24 lg:pt-44">
          <div className="sd-wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-20">
            <StarsWall />
            <div className="flex flex-col gap-8">
              <Headline id="guarantees-reviews" title={t.reviewsTitle} />
              <CheckList items={t.reviews} />
            </div>
          </div>
        </section>

        {/* Données personnelles */}
        <section aria-labelledby="guarantees-data" className="pt-24 lg:pt-44">
          <div className="sd-wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)] lg:gap-24">
            <div className="flex flex-col gap-8 lg:gap-12">
              <Headline id="guarantees-data" title={t.dataTitle} />
              <RuleRows items={t.data} />
            </div>
            <Shutters />
          </div>
        </section>

        {/* En cas de problème */}
        <section aria-labelledby="guarantees-issue" className="pt-24 lg:pt-44">
          <div className="sd-wrap">
            <Headline id="guarantees-issue" title={t.issueTitle} />
            <div className="mt-12 lg:mt-20">
              <TapeSteps items={t.issue} />
            </div>
          </div>
        </section>

        {/* Classement */}
        <section aria-labelledby="guarantees-ranking" className="py-24 lg:py-44">
          <div className="sd-wrap grid gap-8 lg:grid-cols-2 lg:gap-20">
            <Headline id="guarantees-ranking" title={t.rankingTitle} />
            <div className="flex flex-col items-start gap-6">
              <p className="text-lg leading-relaxed text-pretty lg:text-xl lg:leading-relaxed">
                {frenchSpacing(t.rankingText)}
              </p>
              <TextLink href="/criteres-de-classement">
                {t.rankingLink}
                <ArrowRight aria-hidden="true" className="ml-1.5 inline size-4" />
              </TextLink>
            </div>
          </div>
        </section>
      </div>

      <PageClosing id="guarantees-cta" shot={NIGHT_DOOR.shot} ground={NIGHT_DOOR.ground} />
      <SiteAssistantBubble />
    </main>
  );
}
