import type { Metadata } from "next";
import { SHOTS } from "@/components/decors/page/shots";
import { ProAssistant } from "@/components/pro-landing/pro-assistant";
import { FaqJsonLd, FaqList, type FaqItem } from "@/components/site/faq-list";
import { ToolCabinet } from "@/components/site-decors/cabinet/tool-cabinet";
import { GuideToc } from "@/components/site-decors/guides/guide-toc";
import { PageClosing } from "@/components/site-decors/page-closing";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import "@/components/site-decors/guides/guide-article.css";

const t = fr.pro.faqPage;

/** Thèmes de la page : l'essentiel (FAQ de /pro), puis les questions détaillées. */
const CATEGORIES: { id: string; title: string; items: readonly FaqItem[] }[] = [
  { id: "essentiel", title: t.essentials, items: fr.pro.landing.faq },
  ...t.groups.map((group) => ({ id: group.id, title: group.title, items: group.items })),
];

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/pro/faq" },
  ...sharedAs("faq-pro", "/pro/faq"),
};

/**
 * Questions fréquentes des artisans (F-69, ADR 0218) : toutes les réponses publiées pour les
 * pros, classées par thème, avec données structurées FAQPage. Même texte que celui de
 * l'assistant des pages Pro (/assistant-pro.txt). Chaque thème a son tiroir en haut de page.
 */
export default function ProFaqPage() {
  return (
    <main className="sd-main">
      <SceneHero
        id="pro-faq-title"
        title={t.heroTitle}
        accent={t.heroAccent}
        subtitle={t.intro}
        breadcrumbs={[
          { label: fr.site.home, href: "/" },
          { label: fr.nav.pro, href: "/pro" },
          { label: t.title },
        ]}
        wall="208 175 138"
        floor="#c8a37f"
        textWidth="46%"
      >
        <ToolCabinet label={t.title} themes={CATEGORIES} />
      </SceneHero>

      <div className="sd-sheet">
        <div className="sd-wrap ga-grid">
          <aside className="ga-side">
            <nav aria-label={t.categoriesLabel} className="ga-nav">
              <span aria-hidden="true" className="ga-ribbon" />
              <p className="mb-3 text-lg font-bold tracking-tight">{t.categoriesLabel}</p>
              <GuideToc items={CATEGORIES.map(({ id, title }) => ({ id, text: title }))} />
            </nav>
          </aside>
          <div className="ga-article">
            {CATEGORIES.map((category) => (
              <section
                key={category.id}
                id={category.id}
                aria-labelledby={`pro-faq-${category.id}`}
                className="flex scroll-mt-24 flex-col gap-5 lg:scroll-mt-28 lg:gap-7"
              >
                <h2 id={`pro-faq-${category.id}`} className="ga-title">
                  {category.title}
                </h2>
                <FaqList items={category.items} />
              </section>
            ))}
          </div>
        </div>
      </div>

      <PageClosing
        id="pro-faq-contact"
        shot={SHOTS.roomEvening}
        ground="35 43 54"
        title={t.contactTitle}
        text={t.contactText}
        action={{ href: "/pro/inscription", label: fr.pro.landing.hero.signUp }}
        reassurance={[]}
      />
      <FaqJsonLd items={CATEGORIES.flatMap((category) => category.items)} />
      <ProAssistant />
    </main>
  );
}
