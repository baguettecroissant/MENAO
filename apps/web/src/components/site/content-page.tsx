import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { FileTabs } from "../site-decors/legal/file-tabs";
import { WallHero } from "../site-decors/wall/wall-hero";
import "../site-decors/legal/legal-file.css";

const LEGAL_PAGES = [
  { href: "/mentions-legales", label: fr.footer.legalNotice },
  { href: "/cgu", label: fr.footer.terms },
  { href: "/cgv-artisans", label: fr.footer.termsPro },
  { href: "/confidentialite", label: fr.footer.privacy },
  { href: "/cookies", label: fr.footer.cookies },
  { href: "/criteres-de-classement", label: fr.footer.ranking },
] as const;

export type LegalPath = (typeof LEGAL_PAGES)[number]["href"];

/**
 * Pages légales (F-03) : un dossier à onglets, un par document, et le texte sur la feuille du dessus.
 * « draft » pose le tampon de version provisoire (textes en validation juridique).
 */
export function LegalPage({
  path,
  title,
  intro,
  draft = true,
  children,
}: {
  path: LegalPath;
  title: string;
  intro?: string;
  draft?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="sd-main lf-main">
      <WallHero
        id="legal-title"
        title={title}
        subtitle={intro}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: title }]}
      />
      <div className="lf-file">
        <FileTabs label={`${fr.legal.navTitle} : ${title}`} current={path} pages={LEGAL_PAGES} />
        <article className="lf-page">
          {draft && <p className="lf-stamp">{fr.legal.draftBadge}</p>}
          {children}
        </article>
      </div>
    </main>
  );
}

export function ContentSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="lf-title">{frenchSpacing(title)}</h2>
      <div className="flex flex-col gap-4 text-pretty text-foreground/90">{children}</div>
    </section>
  );
}

export function BulletList({
  items,
  ordered = false,
}: {
  items: readonly string[];
  ordered?: boolean;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <List
      className={`flex flex-col gap-3 marker:font-semibold marker:text-primary-strong ${ordered ? "list-decimal pl-7" : "list-disc pl-5"}`}
    >
      {items.map((item) => (
        <li key={item} className="pl-1.5">
          {frenchSpacing(item)}
        </li>
      ))}
    </List>
  );
}
