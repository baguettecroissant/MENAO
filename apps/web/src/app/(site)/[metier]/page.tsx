import type { Metadata } from "next";
import { notFound } from "next/navigation";
import plan from "@/components/home-decors/assets/plan.webp";
import { Guarantees } from "@/components/home-decors/guarantees";
import { Zone } from "@/components/site-decors/zone/zone";
import { Headline } from "@/components/pro-landing/headline";
import { FaqSection } from "@/components/site-decors/faq-section";
import { PageClosing } from "@/components/site-decors/page-closing";
import { HANDSHAKE, NIGHT_STREET } from "@/components/site-decors/shots";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { OtherSide, TradeHead } from "@/components/site-decors/trades/trade-parts";
import { JsonLd } from "@/components/site/json-ld";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { shareImage } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.seo;
const steps = fr.site.clientSteps;
const CONTROLS = fr.pages.guarantees.checks.map((check) => check.title);

// Pages statiques régénérées toutes les heures (spec §4.4).
export const revalidate = 3600;
// Seules les pages générées au build existent : une adresse inconnue répond 404 tout de suite,
// sans fonction ni requête à la base (robots, coût d'hébergement, spec §4.4).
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

export async function generateMetadata({ params }: PageProps<"/[metier]">): Promise<Metadata> {
  const data = await load((await params).metier);
  if (!data) return {};
  const title = `${t.tradeTitle(data.trade.label)} — MENAO`;
  const description = t.tradeMetaDescription(data.trade.label);
  return {
    title,
    description,
    alternates: { canonical: `/${data.trade.code}` },
    openGraph: {
      title,
      description,
      url: `/${data.trade.code}`,
      type: "website",
      locale: "fr_FR",
      siteName: "MENAO",
      // Image du métier (le partage des pages d'un métier montre ce métier).
      images: [shareImage(data.trade.code)],
    },
    twitter: { card: "summary_large_image", images: [shareImage(data.trade.code).url] },
  };
}

/**
 * Page métier (F-02) : la maison du métier, dont on passe la porte pour lire les prestations (référentiel
 * des travaux), communes pilotes vers les pages métier × ville, fonctionnement, garanties et questions
 * fréquentes.
 */
export default async function TradePage({ params }: PageProps<"/[metier]">) {
  const data = await load((await params).metier);
  if (!data) notFound();
  const { trade, communes, works } = data;
  const domain = fr.tradeDomains[trade.code]?.label ?? trade.label;
  const searchHref = `/recherche?metier=${trade.code}`;
  const faq = t.tradeFaq(trade.label);

  return (
    <main className="sd-main">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Service",
              name: t.tradeTitle(trade.label),
              serviceType: trade.label,
              areaServed: { "@type": "AdministrativeArea", name: fr.structuredData.area },
              provider: { "@type": "Organization", "@id": ORGANIZATION_ID, name: fr.meta.name },
              url: absoluteUrl(`/${trade.code}`),
            },
            breadcrumbJsonLd([
              { name: t.breadcrumbHome, path: "/" },
              { name: trade.label, path: `/${trade.code}` },
            ]),
          ],
        }}
      />
      <TradeHead
        id="trade-title"
        code={trade.code}
        label={trade.label}
        title={t.tradeTitle(trade.label)}
        intro={t.tradeIntro(trade.label)}
        breadcrumbs={[{ label: t.breadcrumbHome, href: "/" }, { label: trade.label }]}
        cta={{ href: searchHref, label: t.cta }}
        hint={t.ctaHint}
        works={{ title: t.workTitle(domain), subtitle: t.workSubtitle, items: works }}
      />

      <div className="sd-sheet">
        <Zone
          id="trade-cities"
          title={t.citiesTitle(trade.label)}
          text={t.citiesSubtitle}
          action={null}
          communes={communes}
          sheet={plan}
          href={(c) => `/${trade.code}/${c.slug}`}
          name={(c) => t.cityTitle(trade.label, c.nom)}
          className="pt-20 lg:pt-16"
        />

        <section aria-labelledby="trade-steps" className="pt-24 lg:pt-36">
          <div className="sd-wrap flex flex-col gap-10 lg:gap-16">
            <Headline id="trade-steps" title={steps.title} subtitle={steps.subtitle} />
            <TapeSteps items={steps.items} />
          </div>
        </section>

        <Guarantees id="trade-guarantees" shot={HANDSHAKE} controls={CONTROLS} />

        <FaqSection id="trade-faq" title={fr.home.faqTitle} items={faq}>
          <OtherSide href={`/pro/${trade.code}`}>
            {frenchSpacing(fr.pro.tradeLanding.proTeaser(trade.label))}
          </OtherSide>
        </FaqSection>
      </div>

      <PageClosing
        id="trade-cta"
        shot={NIGHT_STREET.shot}
        ground={NIGHT_STREET.ground}
        action={{ href: searchHref, label: fr.site.cta.action }}
      />
      <SiteAssistantBubble />
    </main>
  );
}
