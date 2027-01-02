import { SOFTWARE_PATH, SOFTWARE_SIGNUP_PATH } from "@menao/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { SiteAnalytics } from "@/components/site/analytics";
import { JsonLd } from "@/components/site/json-ld";
import { AskManon } from "@/components/software/ask-manon";
import { Day } from "@/components/software/day";
import { DeskScene } from "@/components/software/desk-scene";
import { SoftwareLink } from "@/components/software/software-link";
import "@/components/software/software.css";
import { SOFTWARE_PAGE as t } from "@/content/logiciel";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";

/* eslint-disable @next/next/no-img-element -- images précompressées (spec §4.4) */

export const metadata: Metadata = {
  title: `${fr.pro.software.metaTitle} — MENAO`,
  description: fr.pro.software.metaDescription,
  alternates: { canonical: SOFTWARE_PATH },
  ...sharedAs("devis", SOFTWARE_PATH),
};

const SIGN_UP = "/pro/inscription";
const LINKS: { href: Route; label: string }[] = [
  { href: "/contact", label: t.footer.contact },
  { href: "/mentions-legales", label: t.footer.legal },
  { href: "/cgu-professionnels", label: t.footer.terms },
  { href: "/confidentialite-professionnels", label: t.footer.privacy },
];

/**
 * Le logiciel seul (F-515, ADR 0674), pour l'artisan qui a déjà ses clients : trouvée par une
 * recherche, ou ouverte par un conseiller. Page en cache ; le code du conseiller, dans l'adresse,
 * suit le visiteur jusqu'à l'inscription.
 */
export default function SoftwarePage() {
  return (
    <div className="lg">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: t.faq.items.map(({ q, a }) => ({
            "@type": "Question",
            name: q,
            acceptedAnswer: { "@type": "Answer", text: a },
          })),
        }}
      />
      <header className="haut">
        <Link href="/pro" className="logo" aria-label={t.home}>
          <img src="/images/logiciel/logo.svg" alt="" width="127" height="20" />
        </Link>
        <span className="pousse" />
        <Link href="/connexion" className="lien">
          {t.signIn}
        </Link>
        <SoftwareLink href={SOFTWARE_SIGNUP_PATH} className="btn btn-s">
          {t.try}
        </SoftwareLink>
      </header>

      <main>
        <DeskScene />

        <section className="feuille">
          <Day />
          <div className="plaque">
            <span className="vis" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <div className="plaque-in">
              <div className="manon-t">
                <img
                  src="/images/logiciel/manon.webp"
                  alt={t.manon.name}
                  width="560"
                  height="560"
                  loading="lazy"
                />
                <h2>{t.manon.title}</h2>
                <p>{t.manon.text}</p>
              </div>
              <AskManon />
            </div>
          </div>
        </section>

        <section className="mur">
          <span className="olivier" aria-hidden="true">
            <img src="/images/logiciel/olivier.webp" alt="" loading="lazy" />
          </span>
          <div className="cadre">
            <h2>{t.price.title}</h2>
            <div className="email">
              <p className="prix">
                <b>{t.price.amount}</b>
                <span>{t.price.unit}</span>
              </p>
              <p>{t.price.terms}</p>
            </div>
            <SoftwareLink href={SOFTWARE_SIGNUP_PATH} className="btn btn-n">
              {t.try}
            </SoftwareLink>
            <ul className="dedans">
              {t.price.included.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <h3 className="en-plus">{t.price.options.title}</h3>
            <ul className="dedans">
              {t.price.options.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="suite">
          <div className="cadre pont">
            <img src="/images/logiciel/carte.webp" alt="" width="300" height="254" loading="lazy" />
            <div>
              <h2>{t.jobs.title}</h2>
              <p>{t.jobs.text}</p>
              <SoftwareLink href={SIGN_UP} className="fil">
                {t.jobs.cta}
              </SoftwareLink>
            </div>
          </div>
          <div className="cadre faq">
            <h2>{t.faq.title}</h2>
            <div className="carte">
              {t.faq.items.map(({ q, a }, i) => (
                <details key={q} open={i === 0}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="soir">
          <picture>
            <source media="(min-aspect-ratio: 1/1)" srcSet="/images/logiciel/large-soir.webp" />
            <img src="/images/logiciel/haut-soir.webp" alt={t.evening.alt} loading="lazy" />
          </picture>
          <div className="soir-mots">
            <h2>{t.evening.title}</h2>
            <SoftwareLink href={SOFTWARE_SIGNUP_PATH} className="btn btn-b">
              {t.try}
            </SoftwareLink>
          </div>
        </section>
      </main>
      <footer>
        <div className="cadre">
          <img src="/images/logiciel/logo-blanc.svg" alt="MENAO" width="127" height="20" />
          <p>
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </p>
        </div>
      </footer>
      <SiteAnalytics />
    </div>
  );
}
