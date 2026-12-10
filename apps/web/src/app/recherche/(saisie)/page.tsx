import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { NeedForm } from "@/components/project/need-form";
import { NeedFormFromQuery } from "@/components/project/need-form-from-query";
import { SearchAside } from "@/components/project/search-aside";
import { SearchBridge } from "@/components/project/search-bridge";
import { SearchClara } from "@/components/project/search-clara";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";

const t = fr.search;
const p = fr.search.page;

export const metadata: Metadata = {
  title: `${fr.nav.describeProject} — MENAO`,
  description: fr.meta.description,
  alternates: { canonical: "/recherche" },
};

// Page statique (métiers mis en cache) ; la saisie est pré-remplie côté navigateur.
export const revalidate = 3600;

/**
 * Saisie du besoin (F-05), refonte F-271 (ADR 0467, maquette « Refonte de la page recherche ») :
 * grande carte de saisie et colonne « Ce que MENAO comprend » + exemples, puis trois étapes, les
 * engagements et Clara. Ouverte avant le lancement : seul l'envoi aux artisans attend (ADR 0387),
 * bloqué à la vérification des critères (`requestStepOpen`).
 */
export default async function SearchPage() {
  const { trades } = await seoCatalog();
  return (
    <main className="bg-background">
      <SearchBridge>
        <section className="mx-auto grid w-full max-w-[73.75rem] items-start gap-5 px-4 pt-5 pb-2 sm:px-6 lg:grid-cols-12 lg:gap-x-7 lg:gap-y-0 lg:px-6 lg:pt-16 lg:pb-10 xl:px-0">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-7 lg:gap-[1.375rem]">
            <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-strong sm:text-[0.8125rem]">
              <Sparkles aria-hidden="true" className="hidden size-3.5 sm:block" />
              {t.tagline}
            </p>
            <h1 className="text-[2.25rem] leading-[1.04] font-extrabold sm:text-[3rem] lg:text-[3.75rem] lg:leading-[1.02]">
              {t.titleStart} <span className="text-primary">{t.titleAccent}</span>
            </h1>
            <p className="max-w-[35rem] text-base leading-normal text-muted-foreground lg:text-lg lg:leading-[1.55]">
              {p.intro}
            </p>
            <Suspense fallback={<NeedForm trades={trades} variant="search" />}>
              <NeedFormFromQuery trades={trades} variant="search" />
            </Suspense>
          </div>
          <SearchAside className="mt-3 lg:col-span-4 lg:col-start-9 lg:mt-10" />
        </section>

        <section aria-label={p.steps.label} className="mx-auto w-full max-w-[73.75rem]">
          <ol className="grid gap-3 px-4 pt-7 pb-2 sm:px-6 lg:grid-cols-3 lg:gap-5 lg:px-6 lg:pt-6 lg:pb-14 xl:px-0">
            {p.steps.items.map((step) => (
              <li
                key={step.number}
                className="flex gap-3.5 rounded-[1.125rem] border border-border bg-surface p-[1.125rem] lg:flex-col lg:gap-2.5 lg:rounded-[1.25rem] lg:p-6"
              >
                <span
                  aria-hidden="true"
                  className="font-display text-[1.75rem] leading-none font-extrabold text-primary/30 lg:text-[2.5rem] lg:text-primary-soft"
                >
                  {step.number}
                </span>
                <div className="flex flex-col gap-1 lg:gap-2.5">
                  <h2 className="text-[1.0625rem] font-bold lg:text-xl">{step.title}</h2>
                  <p className="text-sm leading-normal text-muted-foreground lg:text-[0.9375rem] lg:leading-[1.55]">
                    <span className="lg:hidden">{step.short}</span>
                    <span className="hidden lg:inline">{step.body}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="artisans-verifies" className="mt-5 bg-surface lg:mt-0">
          <div className="mx-auto grid w-full max-w-[73.75rem] items-center gap-3.5 px-4 py-7 sm:px-6 lg:grid-cols-12 lg:gap-x-7 lg:px-6 lg:py-14 xl:px-0">
            <div className="flex flex-col gap-3.5 lg:col-span-5">
              <h2
                id="artisans-verifies"
                className="text-[1.625rem] leading-[1.1] font-bold lg:text-[2.5rem] lg:leading-[1.05]"
              >
                {fr.trust.title}
              </h2>
              <p className="hidden text-base leading-relaxed text-muted-foreground lg:block">
                {fr.trust.subtitle}
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-2 lg:col-span-6 lg:col-start-7 lg:gap-3.5">
              {fr.trust.stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className="flex flex-col-reverse justify-end gap-1 rounded-[0.875rem] bg-background px-2.5 py-3.5 lg:gap-1.5 lg:rounded-[1.25rem] lg:px-[1.125rem] lg:py-[1.375rem]"
                >
                  <dt className="text-xs text-label lg:text-sm lg:font-medium">
                    <span className="lg:hidden">{p.trustShort[i] ?? stat.label}</span>
                    <span className="hidden lg:inline">{stat.label}</span>
                  </dt>
                  <dd className="font-display text-[1.625rem] leading-none font-extrabold text-primary-strong lg:text-[2.625rem]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <SearchClara trades={trades} />
      </SearchBridge>
    </main>
  );
}
