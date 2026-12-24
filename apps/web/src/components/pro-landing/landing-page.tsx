import { ArrowRight } from "lucide-react";
import { Commission } from "./commission";
import { Fairness } from "./fairness";
import { Film } from "./film";
import { FinalScene } from "./final-scene";
import { Headline } from "./headline";
import "./landing.css";
import { Pains, Proofs } from "./pains";
import { PLANS_WALL } from "./plans/wall";
import { PricingPlans } from "./pricing-plans";
import { ProAssistant } from "./pro-assistant";
import { SignUpPill } from "./sign-up-pill";
import { Tools } from "./tools";
import { TradeIndex } from "./trade-index";
import { FaqJsonLd, FaqList } from "@/components/site/faq-list";
import { ButtonLink, TextLink } from "@/components/ui";
import { Assistants } from "@/components/decors/page/assistants";
import { Steps } from "@/components/decors/page/steps";
import { PhotoJourney } from "@/components/decors/photo/photo-journey";
import { FounderWord } from "@/components/site-decors/founder/founder-word";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { loadPricing, proObjections } from "@/lib/site/pro-plans";

const t = fr.pro.landing;

// Montant de l'abonnement Base si la table des formules n'est pas lisible (150 € HT, ADR 0010).
const BASE_FALLBACK_CENTS = 15000;

/**
 * Espace Pro (F-03), refait en F-348 (ADR 0525) : une journée d'artisan devant un chantier avec vue
 * sur Nice, puis les peines, le mot du fondateur, les preuves, le film, l'outil, les assistants, la
 * commission, les étapes, le réseau, les formules (table plans), les métiers et les questions. Aucun
 * chiffre ni témoignage inventé (F-01) ; les illustrations portent des valeurs d'exemple.
 */
export async function ProLanding() {
  const [{ pricingPlans, baseCents, offer }, { trades }] = await Promise.all([
    loadPricing(),
    seoCatalog(),
  ]);
  const objections = proObjections();

  return (
    <main className="-mt-[4.75rem] bg-background sm:-mt-24">
      <PhotoJourney />

      {/* La suite monte par-dessus la nuit du décor (voir PhotoScene). */}
      <div className="relative z-10 -mt-[100svh] rounded-t-[2rem] bg-background pt-8 sm:rounded-t-[3rem] lg:pt-14">
        <div>
          <Pains />
          <FounderWord audience="pro" className="pt-20 lg:pt-32" />
          <Proofs />

          {/* En vidéo */}
          <section aria-labelledby="pro-video" className="overflow-x-clip pt-24 lg:pt-40">
            <div className="pl-grow mx-auto max-w-[80rem] px-5 sm:px-10">
              <Headline
                id="pro-video"
                title={t.video.title}
                subtitle={t.video.subtitle}
                align="center"
              />
            </div>
            <div className="mx-auto mt-10 max-w-[88rem] px-3 sm:px-6 lg:mt-14">
              <Film />
            </div>
          </section>

          <Tools />
          <Assistants id="pro-agents" />
          <Commission subscriptionCents={baseCents ?? BASE_FALLBACK_CENTS} />
          <Steps />
          <Fairness />
          <SignUpPill />
        </div>

        {/* Formules : aperçu, le détail sur /pro/formules (ADR 0265) */}
        {pricingPlans.length > 0 && (
          <section id="formules" aria-labelledby="pro-plans" className="scroll-mt-10">
            <SunnyWall color={PLANS_WALL} shade="left" className="fo-wall fo-open">
              <div className="pl-grow fo-stack">
                <div>
                  <p className="fo-eyebrow">{t.plansEyebrow}</p>
                  <Headline id="pro-plans" title={t.plansTitle} subtitle={t.plansSubtitle} />
                </div>
                <PricingPlans plans={pricingPlans} offer={offer} compact />
                <ButtonLink
                  href="/pro/formules"
                  variant="secondary"
                  size="lg"
                  className="justify-self-center"
                >
                  {t.plansCompare}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              </div>
            </SunnyWall>
          </section>
        )}

        <div>
          {trades.length > 0 && <TradeIndex trades={trades} />}

          {/* Questions fréquentes */}
          <section aria-labelledby="pro-faq" className="py-24 lg:py-40">
            <div className="pl-grow mx-auto grid max-w-[80rem] gap-9 px-5 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-20">
              <div className="flex flex-col items-start gap-6 lg:sticky lg:top-32 lg:self-start">
                <Headline id="pro-faq" title={t.faqTitle} />
                <TextLink href="/pro/faq">{fr.pro.faqPage.seeAll}</TextLink>
              </div>
              <FaqList items={objections} />
            </div>
            <FaqJsonLd items={objections} />
          </section>
          <SignUpPill />
        </div>

        <FinalScene id="pro-final" />
      </div>
      <ProAssistant />
    </main>
  );
}
