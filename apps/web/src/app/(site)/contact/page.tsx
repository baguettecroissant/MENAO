import type { Metadata } from "next";
import { Headline } from "@/components/pro-landing/headline";
import { HelpLinks } from "@/components/site-decors/contact/help-links";
import { LetterDoor } from "@/components/site-decors/contact/letter-door";
import { PostedLetter } from "@/components/site-decors/contact/letterbox";
import { LETTERBOX } from "@/components/site-decors/contact/shots";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";

const t = fr.pages.contact;
const HELP = [
  { href: "/faq", ...t.help.faq },
  { href: "/mon-espace", ...t.help.chantier },
  { href: "/recherche", ...t.help.project },
  { href: "/pro", ...t.help.pro },
];

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.intro,
  alternates: { canonical: "/contact" },
  ...sharedAs("contact", "/contact"),
};

/**
 * Contact (F-03, refonte ADR 0276) : les raccourcis vers les bonnes ressources d'abord, puis le
 * formulaire (ticket sans compte).
 */
export default function ContactPage() {
  return (
    <main className="sd-main">
      <SceneHero
        id="contact-title"
        title={t.heroTitle}
        accent={t.heroAccent}
        subtitle={t.intro}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: t.title }]}
        shot={LETTERBOX}
        wall="232 183 92"
        size="short"
        height="min(56vw, 88svh)"
        room="min(100vw, 34rem)"
        wideAt="100% 50%"
        tallAt="50% 100%"
        textWidth="47%"
      >
        <PostedLetter />
      </SceneHero>

      <div className="sd-sheet">
        <div className="sd-wrap grid items-start gap-16 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-24 lg:py-36">
          <section aria-labelledby="contact-help-title" className="lg:sticky lg:top-32">
            <Headline id="contact-help-title" title={t.helpTitle} />
            <div className="mt-8 lg:mt-12">
              <HelpLinks items={HELP} />
            </div>
          </section>
          <section aria-labelledby="contact-form-title">
            <LetterDoor />
          </section>
        </div>
      </div>
    </main>
  );
}
