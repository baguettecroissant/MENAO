import type { Metadata } from "next";
import { FaqJsonLd, FaqList, type FaqItem } from "@/components/site/faq-list";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { PageClosing } from "@/components/site-decors/page-closing";
import { Intercom } from "@/components/site-decors/questions/intercom";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { RINGING } from "@/components/site-decors/shots";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";

const t = fr.pages.faq;
const CATEGORIES: { id: string; title: string; items: readonly FaqItem[] }[] = [
  { id: "projet", ...t.project },
  { id: "paiements", ...t.payments },
  { id: "confiance", ...t.trust },
  { id: "artisans", ...t.pros },
];

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/faq" },
  ...sharedAs("faq", "/faq"),
};

/**
 * Questions fréquentes (F-03), classées par thème, avec données structurées FAQPage : chaque thème a
 * son bouton sur l'interphone du haut de page.
 */
export default function FaqPage() {
  return (
    <main className="sd-main">
      <SceneHero
        id="faq-title"
        title={t.heroTitle}
        accent={t.heroAccent}
        subtitle={t.intro}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: t.title }]}
        wall="249 181 75"
        floor="#efd1b0"
        textWidth="38%"
      >
        <Intercom label={t.categoriesLabel} themes={CATEGORIES} />
      </SceneHero>

      <div className="sd-sheet py-16 lg:py-28">
        {CATEGORIES.map((category) => (
          <section
            key={category.id}
            id={category.id}
            aria-labelledby={`faq-${category.id}`}
            className="sd-wrap grid scroll-mt-20 gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-20 lg:py-14"
          >
            <h2
              id={`faq-${category.id}`}
              className="text-[2rem] leading-[1.02] font-bold tracking-[-0.036em] text-balance lg:sticky lg:top-32 lg:self-start lg:text-[clamp(2.25rem,3.3vw,4rem)]"
            >
              {category.title}
            </h2>
            <FaqList items={category.items} />
          </section>
        ))}
      </div>

      <PageClosing
        id="faq-contact"
        shot={RINGING.shot}
        ground={RINGING.ground}
        title={t.contactTitle}
        text={t.contactText}
        action={{ href: "/contact", label: t.contactCta }}
        reassurance={[]}
      />
      <FaqJsonLd items={CATEGORIES.flatMap((category) => category.items)} />
      <SiteAssistantBubble />
    </main>
  );
}
