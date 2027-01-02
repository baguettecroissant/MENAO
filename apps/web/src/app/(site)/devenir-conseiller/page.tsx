import { ArrowRight, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ApplicationForm } from "@/components/recruitment/application-form";
import { Headline } from "@/components/pro-landing/headline";
import { JsonLd } from "@/components/site/json-ld";
import { CheckList } from "@/components/site-decors/check-list";
import "@/components/site-decors/crew/crew.css";
import { CrewGate } from "@/components/site-decors/crew/gate";
import { ToolPhones } from "@/components/site-decors/crew/phones";
import { GainStairs } from "@/components/site-decors/crew/stairs";
import { FaqSection } from "@/components/site-decors/faq-section";
import { ClipBoard } from "@/components/site-decors/paper";
import { RuleRows } from "@/components/site-decors/rule-rows";
import "@/components/site-decors/site-decors.css";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { sharedAs } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pages.recruitment;
const PATH = "/devenir-conseiller";

export const metadata: Metadata = {
  title: `${t.metaTitle} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: PATH },
  ...sharedAs("conseiller", "/devenir-conseiller"),
};

/** Petite ligne au-dessus d'un titre. */
const Eyebrow = ({ children }: { children: string }) => (
  <p className="sd-eyebrow mb-3 lg:mb-4">{frenchSpacing(children)}</p>
);

/**
 * Devenir commercial MENAO (F-183, lots 77 et 79, ADR 0380 et 0382) : l'équipe au portail, pourquoi
 * maintenant, l'outil sur trois téléphones, l'escalier des gains (sans montant), les profils, le
 * déroulé, les questions, puis la candidature en 3 étapes avec CV. Page statique ; la candidature
 * passe par une action serveur. Aucune mention d'IA ni de montant.
 */
export default function RecruitmentPage() {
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
              url: absoluteUrl(PATH),
              inLanguage: "fr-FR",
              publisher: { "@id": ORGANIZATION_ID },
            },
            breadcrumbJsonLd([
              { name: fr.seo.breadcrumbHome, path: "/" },
              { name: t.title, path: PATH },
            ]),
          ],
        }}
      />
      <header className="cw-hero" data-head="ink" data-opening="ink" data-edge-top="#efbd74">
        <SunnyWall color="250 200 122" shade="left" className="cw-wall">
          <div className="cw-text">
            <Eyebrow>{t.eyebrow}</Eyebrow>
            <h1 id="commercial-titre" className="sd-title">
              {t.heroTitle}
            </h1>
            <p className="sd-lead">
              {frenchSpacing(t.introStart)}
              <b className="font-semibold">{t.introStrong}</b>
              {t.introEnd}
            </p>
            <div className="sd-actions">
              <ButtonLink href={"#candidature" as AnyRoute} size="lg">
                {t.apply}
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <Link href={"#outil" as AnyRoute} className="sd-quiet">
                <Play aria-hidden="true" className="size-4" />
                {t.seeTool}
              </Link>
            </div>
          </div>
          <CrewGate alt={t.photoAlt} />
          <div className="cw-checks">
            <ul>
              {t.heroChecks.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p>{t.welcomeWomen}</p>
          </div>
        </SunnyWall>
      </header>

      <div className="sd-sheet">
        <ul className="sd-wrap grid gap-x-10 pt-16 pb-20 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-12 lg:pt-32 lg:pb-40">
          {t.why.map((item) => (
            <li key={item.title} className="border-t border-foreground/14 py-6 lg:py-8">
              <h2 className="text-2xl font-bold tracking-tight lg:text-[1.75rem]">
                {frenchSpacing(item.title)}
              </h2>
              <p className="mt-2 text-[1.0625rem] leading-relaxed text-pretty text-label">
                {frenchSpacing(item.text)}
              </p>
            </li>
          ))}
        </ul>

        <section id="outil" aria-labelledby="commercial-outil" className="scroll-mt-16">
          <SunnyWall color="243 200 176" className="pt-20 pb-16 lg:pt-32 lg:pb-24">
            <div className="cw-tool">
              <div className="cw-tool-text">
                <div>
                  <Eyebrow>{t.tool.eyebrow}</Eyebrow>
                  <Headline id="commercial-outil" title={t.tool.title} subtitle={t.tool.lead} />
                </div>
                <CheckList items={t.tool.checks} />
              </div>
              <ToolPhones label={t.tool.carousel} phones={t.tool.phones} />
            </div>
          </SunnyWall>
        </section>

        <GainStairs
          id="commercial-gains"
          eyebrow={t.earnings.eyebrow}
          title={t.earnings.title}
          lead={t.earnings.lead}
          steps={t.earnings.steps}
        />

        <section
          aria-labelledby="commercial-profils"
          className="sd-wrap grid gap-10 pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-44"
        >
          <div className="lg:sticky lg:top-32 lg:self-start">
            <Eyebrow>{t.profiles.eyebrow}</Eyebrow>
            <Headline id="commercial-profils" title={t.profiles.title} />
          </div>
          <div>
            <RuleRows items={t.profiles.items} />
            <div className="mt-8 lg:mt-12">
              <CheckList items={t.profiles.checks} />
            </div>
            <p className="border-t border-foreground/14 pt-6 text-lg font-bold lg:pt-8 lg:text-xl">
              {t.welcomeWomen}
            </p>
          </div>
        </section>

        <section aria-labelledby="commercial-deroule" className="sd-wrap pt-24 lg:pt-44">
          <Headline id="commercial-deroule" title={t.process.title} />
          <div className="mt-10 lg:mt-20">
            <TapeSteps items={t.process.steps} />
          </div>
        </section>

        <FaqSection id="commercial-questions" title={t.faqTitle} items={t.faq} structured={false} />

        <section id="candidature" aria-labelledby="commercial-candidature" className="scroll-mt-16">
          <SunnyWall shade="left" className="pt-20 pb-24 lg:pt-36 lg:pb-40">
            <div className="sd-wrap grid items-start gap-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-24">
              <div className="grid gap-8 lg:sticky lg:top-40 lg:gap-12">
                <div>
                  <Eyebrow>{t.formEyebrow}</Eyebrow>
                  <Headline id="commercial-candidature" title={t.formTitle} subtitle={t.formLead} />
                </div>
                <CheckList items={t.formChecks} />
              </div>
              <ClipBoard>
                <ApplicationForm />
              </ClipBoard>
            </div>
          </SunnyWall>
        </section>
      </div>
    </main>
  );
}
