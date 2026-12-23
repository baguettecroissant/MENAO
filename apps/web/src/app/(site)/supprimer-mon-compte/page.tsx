import type { Metadata } from "next";
import { BulletList, ContentSection } from "@/components/site/content-page";
import { PageHero } from "@/components/site/page-hero";
import { ButtonLink, TextLink } from "@/components/ui";
import { COMPANY } from "@/content/legal/company";
import { fr } from "@/i18n/fr";

const t = fr.account.deletion.page;

export const metadata: Metadata = {
  title: t.title,
  description: t.intro,
  alternates: { canonical: "/supprimer-mon-compte" },
  // Page de service, donnée aux stores : lisible par tous, sans place dans les moteurs de recherche.
  robots: { index: false, follow: true },
};

/**
 * « Supprimer mon compte », sans l'application (ADR 0526) : adresse web exigée par Google Play pour
 * toute application qui permet de créer un compte. La demande elle-même reste celle de « Mon compte »
 * (`request_account_deletion`, F-52).
 */
// TODO(legal) : durées de conservation reprises de la politique de confidentialité, à valider avec
// elle ; sort d'un abonnement artisan en cours au moment de la demande à préciser.
export default function DeleteAccountPage() {
  return (
    <main className="bg-background">
      <PageHero
        id="deletion-title"
        tone="soft"
        eyebrow={t.eyebrow}
        title={t.title}
        subtitle={t.intro}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: fr.account.deletion.title }]}
      />
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <article className="flex flex-col gap-8 rounded-card border border-border bg-surface p-6 text-[0.9375rem] leading-relaxed shadow-card sm:p-10">
          <ContentSection title={t.stepsTitle}>
            <BulletList items={t.steps} ordered />
            <ButtonLink href="/compte?supprimer=1" size="lg" className="mt-2 self-start">
              {t.action}
            </ButtonLink>
          </ContentSection>
          <ContentSection title={t.noAccessTitle}>
            <p>
              {t.noAccessBefore}
              <a
                href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(fr.account.deletion.title)}`}
                className="font-medium text-primary-strong underline-offset-2 hover:underline"
              >
                {COMPANY.email}
              </a>
              {t.noAccessAfter}
            </p>
          </ContentSection>
          <ContentSection title={t.removedTitle}>
            <BulletList items={t.removed} />
          </ContentSection>
          <ContentSection title={t.keptTitle}>
            <BulletList items={t.kept} />
            <TextLink href="/confidentialite" className="self-start">
              {t.privacy}
            </TextLink>
          </ContentSection>
        </article>
      </div>
    </main>
  );
}
