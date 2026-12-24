import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Headline } from "@/components/pro-landing/headline";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { CheckList } from "@/components/site-decors/check-list";
import { FaqSection } from "@/components/site-decors/faq-section";
import { BathStory } from "@/components/site-decors/how/bath-story";
import { PageClosing } from "@/components/site-decors/page-closing";
import { ScenePicture } from "@/components/site-decors/scene-picture";
import { NIGHT_BATH, SITE } from "@/components/site-decors/shots";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pages.howItWorks;
const faq = fr.pages.faq;
const FAQ = [
  faq.project.items[0]!,
  faq.project.items[3]!,
  faq.payments.items[0]!,
  faq.trust.items[2]!,
];

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/comment-ca-marche" },
  ...sharedAs("fonctionnement", "/comment-ca-marche"),
};

/**
 * Comment ça marche (F-03) : le parcours du particulier dans une seule pièce qui change au fil des
 * six étapes, le rôle de MENAO, le parcours de l'artisan et les questions fréquentes.
 */
export default function HowItWorksPage() {
  return (
    <main className="sd-main">
      <BathStory />

      <div className="sd-sheet sd-over">
        {/* Rôle de MENAO */}
        <section aria-labelledby="how-role" className="pt-24 lg:pt-40">
          <div className="sd-wrap">
            <Headline id="how-role" title={t.roleTitle} subtitle={t.roleSubtitle} />
            <div className="mt-12 grid gap-12 lg:mt-20 lg:grid-cols-2 lg:gap-20">
              <CheckList title={t.doesTitle} items={t.does} />
              <CheckList title={t.doesNotTitle} items={t.doesNot} mark="no" />
            </div>
          </div>
        </section>

        {/* Parcours de l'artisan */}
        <section id="artisans" aria-labelledby="how-pro" className="scroll-mt-16 pt-24 lg:pt-40">
          <div className="px-2 sm:px-3">
            <div className="hi-frame" data-tone="wall">
              <ScenePicture shot={SITE} photoClassName="hi-photo" />
              <span aria-hidden="true" className="hi-veil" />
              <div className="hi-text">
                <h2 id="how-pro" className="hh-title pl-rise">
                  {frenchSpacing(t.proTitle)}
                </h2>
                <p className="hh-lead">{frenchSpacing(t.proSubtitle)}</p>
                <Link href="/pro" className="hi-button group">
                  {t.proCta}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
                <p className="font-semibold">{t.proNote}</p>
              </div>
            </div>
          </div>
          <div className="sd-wrap mt-14 lg:mt-24">
            <TapeSteps items={t.pro} />
          </div>
        </section>

        <FaqSection id="how-faq" title={t.faqTitle} items={FAQ} />
      </div>

      <PageClosing
        id="how-cta"
        shot={NIGHT_BATH.shot}
        ground={NIGHT_BATH.ground}
        secondary={{ href: "/pro", label: t.ctaPro }}
      />
      <SiteAssistantBubble />
    </main>
  );
}
