import { ArrowRight, Check, CircleCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { FinalScene } from "./final-scene";
import { FaqSection } from "@/components/site-decors/faq-section";
import { FEATURE_DEMOS } from "@/components/site-decors/pro/feature-demos";
import { FeatureSteps } from "@/components/site-decors/pro/feature-steps";
import { FEATURE_SHOTS } from "@/components/site-decors/pro/shots";
import { ToolCards } from "@/components/site-decors/pro/tool-cards";
import { ManonInside } from "@/components/site-decors/pro/manon-inside";
import { RuleRows } from "@/components/site-decors/rule-rows";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { proFaqItems, proFeature, type ProFeatureSlug } from "@/lib/site/pro-features";
import { loadPricing } from "@/lib/site/pro-plans";
import { frenchSpacing } from "@/lib/site/typography";
import { CallbackLink } from "./callback-link";
import { Headline } from "./headline";
import { ProAssistant } from "./pro-assistant";

const t = fr.pro.landing;
const f = t.featurePages;

const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/**
 * Gabarit des pages par fonction de l'Espace Pro (lot 21, ADR 0267), au style de la page /pro
 * (F-03) : la fonction en photo sur le chantier, une démonstration par étape, ce que l'artisan y
 * gagne, extrait du comparatif (valeurs lues en base), questions, autres fonctions et appel final.
 */
export async function FeaturePage({ slug }: { slug: ProFeatureSlug }) {
  const feature = proFeature(slug);
  const text = feature.text;
  const scene = FEATURE_SHOTS[slug];
  const { pricingPlans, comparison } = await loadPricing();
  // Lignes dans l'ordre de la page (et non du comparatif), valeurs lues en base.
  const allRows = comparison.flatMap((group) => group.items);
  const rows = feature.included
    .map((libelle) => allRows.find((item) => item.libelle === libelle))
    .filter((item): item is (typeof allRows)[number] => item !== undefined);
  const faq = proFaqItems(feature.faq);

  return (
    <main className="sd-main">
      <SceneHero
        id="fonction-title"
        title={text.title}
        subtitle={text.lead}
        breadcrumbs={[
          { label: fr.site.home, href: "/" },
          { label: f.breadcrumb, href: "/pro" },
          { label: text.eyebrow },
        ]}
        actions={
          <>
            <ButtonLink href="/pro/inscription" size="lg">
              {t.hero.signUp}
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
            <CallbackLink />
          </>
        }
        foot={
          <ul className="sd-checks">
            {[text.availability, f.trial, f.noCommission].map((item) => (
              <li key={item}>
                <CircleCheck aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        }
        shot={scene.shot}
        wall={scene.wall}
        size="short"
        height="min(54vw, 90svh)"
        room="min(126vw, 42rem)"
        wideAt="100% 60%"
        tallAt="60% 100%"
        stack
      />

      <div className="sd-sheet">
        <FeatureSteps
          id="fonction-etapes"
          title={text.stepsTitle}
          steps={text.steps}
          demos={FEATURE_DEMOS[slug]}
        />

        {slug === "secretaire-telephonique" && <ManonInside id="fonction-menao" />}

        <section
          aria-labelledby="fonction-gains"
          className="sd-wrap grid gap-9 pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-44"
        >
          <div className="lg:sticky lg:top-32 lg:self-start">
            <Headline id="fonction-gains" title={f.gainsTitle} />
          </div>
          <RuleRows items={text.gains} />
        </section>

        {rows.length > 0 && pricingPlans.length > 0 && (
          <section aria-labelledby="fonction-formules" className="sd-wrap pt-24 lg:pt-40">
            <Headline id="fonction-formules" title={text.includedTitle} />
            <div
              role="group"
              aria-labelledby="fonction-formules"
              tabIndex={0}
              className={`mt-8 overflow-x-auto lg:mt-14 ${focusRing}`}
            >
              <table className="w-full min-w-[34rem] border-collapse text-left">
                <thead>
                  <tr>
                    <th scope="col" className="py-4 pr-5 font-semibold text-muted-foreground">
                      {f.includedHead}
                    </th>
                    {pricingPlans.map((plan) => (
                      <th
                        key={plan.code}
                        scope="col"
                        className={`px-5 py-4 text-center ${plan.recommandee ? "rounded-t-3xl bg-surface" : ""}`}
                      >
                        <span className="font-display text-xl font-bold tracking-tight lg:text-2xl">
                          {plan.nom}
                        </span>
                        <span className="block text-sm font-medium text-muted-foreground">
                          {euros.format(plan.monthlyCents / 100)} {t.perMonth}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.libelle} className="group/row border-t border-foreground/14">
                      <th scope="row" className="py-4 pr-5 font-medium lg:py-5 lg:text-lg">
                        {row.libelle}
                      </th>
                      {row.cells.map((cell, i) => (
                        <td
                          key={pricingPlans[i]?.code ?? i}
                          className={`px-5 py-4 text-center ${pricingPlans[i]?.recommandee ? "bg-surface group-last/row:rounded-b-3xl" : ""}`}
                        >
                          {cell.kind === "inclus" ? (
                            <Check
                              aria-label={t.compare.included}
                              className="mx-auto size-6 text-success"
                              strokeWidth={3}
                            />
                          ) : cell.kind === "absent" ? (
                            <span aria-label={t.compare.notIncluded} className="text-border-strong">
                              —
                            </span>
                          ) : (
                            <span className="font-semibold">{cell.text}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Link
              href={"/pro/formules" as Route}
              className={`mt-6 inline-flex items-center gap-2 rounded-sm text-lg font-semibold text-primary-strong hover:underline ${focusRing}`}
            >
              {t.plansCompare}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </section>
        )}

        {slug === "facturation" && (
          <div className="sd-wrap pt-16 lg:pt-28">
            <Link
              href={"/guides/facture-electronique-artisans" as Route}
              className={`group flex items-center gap-6 rounded-lg border-y border-foreground/14 py-6 text-xl leading-snug font-bold tracking-tight lg:py-9 lg:text-3xl ${focusRing}`}
            >
              <span className="text-balance">{frenchSpacing(f.guideTitle)}</span>
              <ArrowRight
                aria-hidden="true"
                className="ml-auto size-6 shrink-0 text-primary-strong transition-transform group-hover:translate-x-1 lg:size-8"
              />
            </Link>
          </div>
        )}

        {faq.length > 0 && <FaqSection id="fonction-faq" title={text.faqTitle} items={faq} />}

        <ToolCards
          id="fonction-autres"
          title={f.othersTitle}
          exclude={slug}
          className={faq.length > 0 ? "" : "pt-24 lg:pt-40"}
        />
        <div className="h-24 lg:h-40" />
      </div>

      <FinalScene id="fonction-final" />
      <ProAssistant />
    </main>
  );
}
