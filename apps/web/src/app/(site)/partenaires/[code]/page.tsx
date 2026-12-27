import { normalizePartnerCode } from "@menao/core";
import { parsePartnerPage } from "@menao/validation";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Headline } from "@/components/pro-landing/headline";
import { NeedForm } from "@/components/project/need-form";
import { FobPair } from "@/components/site-decors/partners/fob-pair";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { WallHero } from "@/components/site-decors/wall/wall-hero";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { sharedAs } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.partnerPage;

// Pages générées à la première visite puis gardées en cache une heure (spec §4.4).
export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

async function load(raw: string) {
  const code = normalizePartnerCode(raw);
  if (!code) return null;
  return parsePartnerPage(
    await mustRead(() => createPublicClient().rpc("partner_page", { p_code: code })),
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/partenaires/[code]">): Promise<Metadata> {
  const page = await load((await params).code);
  if (!page) return {};
  return {
    title: `${t.metaTitle(page.nom)} — MENAO`,
    description: t.metaDescription(page.nom),
    alternates: { canonical: `/partenaires/${page.code}` },
    ...sharedAs("accueil", `/partenaires/${page.code}`),
    // Page de campagne d'un partenaire : jamais indexée (contenu proche d'une page à l'autre).
    robots: { index: false, follow: true },
  };
}

/**
 * Page co-marquée d'un partenaire (F-59, lot 3, ADR 0142) : « <Partenaire> vous recommande
 * MENAO », son message, le formulaire de demande (attribuée au partenaire), le fonctionnement et
 * une mention de transparence. En ligne seulement si un admin l'a activée.
 */
export default async function PartnerLandingPage({ params }: PageProps<"/partenaires/[code]">) {
  const page = await load((await params).code);
  if (!page) notFound();
  const { trades } = await seoCatalog();
  const steps = fr.site.clientSteps;

  return (
    <main className="sd-main">
      <WallHero
        id="page-partenaire"
        title={t.title(page.nom)}
        subtitle={t.lead}
        aside={<FobPair name={page.nom} />}
      />

      <div className="sd-sheet">
        <section
          aria-labelledby="page-partenaire-formulaire"
          className="sd-wrap grid grid-cols-1 gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-20 lg:py-32"
        >
          <div className="flex flex-col gap-8 lg:gap-12">
            <Headline
              id="page-partenaire-formulaire"
              title={t.formTitle}
              subtitle={t.formLead}
              className="order-2 lg:order-none"
            />
            {/* Sur mobile, le mot du partenaire avant le formulaire : c'est lui qui donne confiance. */}
            {page.message && (
              <figure className="border-l-4 border-primary pl-5 lg:pl-7">
                <blockquote className="text-xl leading-snug font-medium text-pretty lg:text-2xl">
                  {frenchSpacing(page.message)}
                </blockquote>
                <figcaption className="mt-3 font-semibold text-primary-strong">
                  {t.messageFrom(page.nom)}
                </figcaption>
              </figure>
            )}
          </div>
          <div className="flex flex-col gap-5">
            <NeedForm trades={trades} partnerCode={page.code} />
            <p className="mt-6 border-t border-foreground/14 pt-6 text-pretty text-label">
              {t.transparency(page.nom)}{" "}
              <TextLink href="/garanties" className="font-semibold">
                {t.guarantees}
              </TextLink>
            </p>
          </div>
        </section>

        <section
          aria-labelledby="page-partenaire-etapes"
          className="sd-wrap pt-10 pb-24 lg:pt-12 lg:pb-40"
        >
          <Headline id="page-partenaire-etapes" title={steps.title} subtitle={steps.subtitle} />
          <div className="mt-10 lg:mt-20">
            <TapeSteps items={steps.items} />
          </div>
        </section>
      </div>
    </main>
  );
}
