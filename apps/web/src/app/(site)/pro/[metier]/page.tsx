import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { SHOTS } from "@/components/decors/page/shots";
import plan from "@/components/home-decors/assets/plan.webp";
import { Zone } from "@/components/site-decors/zone/zone";
import { Headline } from "@/components/pro-landing/headline";
import { Proofs } from "@/components/pro-landing/pains";
import { PriceGuarantee } from "@/components/pro-landing/price-guarantee";
import { ProAssistant } from "@/components/pro-landing/pro-assistant";
import { FaqSection } from "@/components/site-decors/faq-section";
import { PageClosing } from "@/components/site-decors/page-closing";
import { ToolCards } from "@/components/site-decors/pro/tool-cards";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { OtherSide, TradeHead } from "@/components/site-decors/trades/trade-parts";
import { JsonLd } from "@/components/site/json-ld";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { shareImage } from "@/lib/site/images";
import { loadPricing } from "@/lib/site/pro-plans";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";

const t = fr.pro.tradeLanding;
const landing = fr.pro.landing;

// Pages statiques régénérées toutes les heures (spec §4.4).
export const revalidate = 3600;
// Seuls les métiers connus au build existent : une adresse inconnue répond 404 sans requête.
export const dynamicParams = false;

export async function generateStaticParams() {
  const { trades } = await seoCatalog();
  return trades.map((tr) => ({ metier: tr.code }));
}

async function load(metier: string) {
  const { trades, communes, workTypes } = await seoCatalog();
  const trade = trades.find((tr) => tr.code === metier);
  if (!trade) return null;
  return { trade, communes, works: workTypes.filter((w) => w.trade_code === trade.code) };
}

export async function generateMetadata({ params }: PageProps<"/pro/[metier]">): Promise<Metadata> {
  const data = await load((await params).metier);
  if (!data) return {};
  const title = `${t.metaTitle(data.trade.label)} — MENAO`;
  const description = t.metaDescription(data.trade.label);
  const path = `/pro/${data.trade.code}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      locale: "fr_FR",
      siteName: "MENAO",
      images: [shareImage(data.trade.code, "pro")],
    },
    twitter: { card: "summary_large_image", images: [shareImage(data.trade.code, "pro").url] },
  };
}

/**
 * Espace Pro par métier (ADR 0134) : acquisition des artisans d'un métier (« artisan plombier
 * Alpes-Maritimes »). Prestations du métier (référentiel des travaux), fonctionnement, communes
 * pilotes et questions fréquentes, avec les mêmes engagements que la page Espace Pro.
 */
export default async function ProTradePage({ params }: PageProps<"/pro/[metier]">) {
  const data = await load((await params).metier);
  if (!data) notFound();
  const { trade, communes, works } = data;
  // Prix d'entrée lu en base (ADR 0267).
  const { pricingPlans } = await loadPricing();
  const entry = pricingPlans.find((plan) => plan.ouverte) ?? pricingPlans[0];
  const path = `/pro/${trade.code}`;
  const faq = t.faq(trade.label);

  return (
    <main className="sd-main">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              name: t.title(trade.label),
              description: t.metaDescription(trade.label),
              url: absoluteUrl(path),
              inLanguage: "fr-FR",
              audience: {
                "@type": "BusinessAudience",
                audienceType: t.audience(trade.label),
              },
              publisher: { "@id": ORGANIZATION_ID },
            },
            breadcrumbJsonLd([
              { name: fr.seo.breadcrumbHome, path: "/" },
              { name: t.breadcrumb, path: "/pro" },
              { name: trade.label, path },
            ]),
          ],
        }}
      />
      <TradeHead
        id="pro-trade-title"
        code={trade.code}
        label={trade.label}
        title={t.title(trade.label)}
        intro={t.subtitle(trade.label)}
        breadcrumbs={[
          { label: fr.seo.breadcrumbHome, href: "/" },
          { label: t.breadcrumb, href: "/pro" },
          { label: trade.label },
        ]}
        cta={{ href: "/pro/inscription", label: t.signUp }}
        hint={landing.hero.proofs.join(" · ")}
        works={{ title: t.worksTitle(trade.label), subtitle: t.worksSubtitle, items: works }}
      />

      <div className="sd-sheet">
        <Proofs />

        {/* Les outils, vers les pages par fonction (ADR 0267) */}
        <ToolCards
          id="pro-trade-tools"
          title={landing.featurePages.toolsTitle}
          className="pt-24 lg:pt-40"
        />

        <section aria-labelledby="pro-trade-steps" className="py-24 lg:py-40">
          <div className="sd-wrap flex flex-col gap-10 lg:gap-16">
            <Headline
              id="pro-trade-steps"
              title={landing.steps.title}
              subtitle={landing.steps.subtitle}
            />
            <TapeSteps items={landing.steps.items} />
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/pro/inscription" size="lg">
                {t.signUp}
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink href="/pro" variant="ghost" size="lg">
                {t.more}
              </ButtonLink>
            </div>
          </div>
        </section>

        {entry && <PriceGuarantee plan={entry} />}

        <Zone
          id="pro-trade-cities"
          title={t.citiesTitle}
          text={t.citiesSubtitle}
          action={
            <div className="lg:max-w-[21rem]">
              <OtherSide href={`/${trade.code}`}>{t.clientPage(trade.label)}</OtherSide>
            </div>
          }
          communes={communes}
          sheet={plan}
          href={null}
          className="pt-24 lg:pt-24"
        />

        <FaqSection id="pro-trade-faq" title={t.faqTitle(trade.label)} items={faq}>
          <Link
            href="/pro/formules"
            className="inline-flex items-center gap-2 text-lg font-semibold text-primary-strong hover:underline"
          >
            {landing.hero.plans}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </FaqSection>
      </div>

      <PageClosing
        id="pro-trade-cta"
        shot={SHOTS.roomEvening}
        ground="35 43 54"
        title={t.ctaTitle}
        text={t.ctaText}
        action={{ href: "/pro/inscription", label: t.signUp }}
        secondary={{ href: "/pro", label: t.more }}
        reassurance={landing.finalReassurance}
      />
      <ProAssistant />
    </main>
  );
}
