import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Headline } from "@/components/pro-landing/headline";
import { JsonLd } from "@/components/site/json-ld";
import { CheckList } from "@/components/site-decors/check-list";
import { ClipBoard } from "@/components/site-decors/paper";
import { KeyFobs } from "@/components/site-decors/partners/key-fobs";
import { COUNTER } from "@/components/site-decors/partners/shots";
import { RuleRows } from "@/components/site-decors/rule-rows";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { sharedAs } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";
import { PartnerApplicationForm } from "./partner-application-form";

const t = fr.pages.partners;

export const metadata: Metadata = {
  title: `${t.metaTitle} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/partenaires" },
  ...sharedAs("partenaires", "/partenaires"),
};

/**
 * Programme Partenaires, page publique (F-59, ADR 0139, refonte ADR 0276) : à qui il s'adresse,
 * comment il fonctionne, ce qui est récompensé (sans montant), transparence, candidature.
 */
export default function PartnersPage() {
  return (
    <main className="sd-main">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              name: t.title,
              description: t.metaDescription,
              url: absoluteUrl("/partenaires"),
              inLanguage: "fr-FR",
              publisher: { "@id": ORGANIZATION_ID },
            },
            breadcrumbJsonLd([
              { name: fr.seo.breadcrumbHome, path: "/" },
              { name: t.title, path: "/partenaires" },
            ]),
          ],
        }}
      />
      <SceneHero
        id="partenaires-titre"
        title={t.heroTitle}
        accent={t.heroAccent}
        subtitle={t.intro}
        breadcrumbs={[{ label: fr.seo.breadcrumbHome, href: "/" }, { label: t.title }]}
        actions={
          <ButtonLink href={"#candidature" as AnyRoute} size="lg">
            {t.formTitle}
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        }
        shot={COUNTER}
        wall="241 214 179"
        size="short"
        height="min(58vw, 92svh)"
        room="min(118vw, 40rem)"
        wideAt="100% 42%"
        tallAt="50% 100%"
        textWidth="52%"
      />

      <div className="sd-sheet">
        <section aria-labelledby="partenaires-cible">
          <SunnyWall className="py-20 lg:py-32">
            <div className="sd-wrap grid gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] xl:items-center xl:gap-16">
              <Headline id="partenaires-cible" title={t.audienceTitle} />
              <KeyFobs items={t.audiences} />
            </div>
          </SunnyWall>
        </section>

        <section aria-labelledby="partenaires-etapes" className="sd-wrap pt-24 lg:pt-40">
          <Headline id="partenaires-etapes" title={t.stepsTitle} />
          <div className="mt-10 lg:mt-20">
            <TapeSteps items={t.steps} />
          </div>
        </section>

        <section
          aria-labelledby="partenaires-regles"
          className="sd-wrap grid gap-10 pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-44"
        >
          <div className="lg:sticky lg:top-32 lg:self-start">
            <Headline id="partenaires-regles" title={t.rulesTitle} />
          </div>
          <div>
            <RuleRows items={t.rules} />
            <p className="border-t border-foreground/14 pt-5 text-[1.0625rem] text-label lg:pt-7 lg:text-lg">
              {t.amounts}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="partenaires-transparence"
          className="sd-wrap grid gap-8 pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-36"
        >
          <Headline id="partenaires-transparence" title={t.trustTitle} />
          <CheckList items={t.trust} />
        </section>

        <section
          id="candidature"
          aria-labelledby="partenaires-candidature"
          className="scroll-mt-16 pt-24 lg:pt-44"
        >
          <SunnyWall shade="left" className="pt-20 pb-24 lg:pt-36 lg:pb-40">
            <div className="sd-wrap grid items-start gap-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-24">
              <div className="lg:sticky lg:top-40">
                <Headline id="partenaires-candidature" title={t.formTitle} subtitle={t.formLead} />
              </div>
              <ClipBoard>
                <PartnerApplicationForm />
              </ClipBoard>
            </div>
          </SunnyWall>
        </section>
      </div>
    </main>
  );
}
