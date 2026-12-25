import type { Metadata } from "next";
import { Suspense } from "react";
import { NeedForm } from "@/components/project/need-form";
import { NeedFormFromQuery } from "@/components/project/need-form-from-query";
import { SearchBridge } from "@/components/project/search-bridge";
import { SearchClara } from "@/components/project/search-clara";
import { SearchExamples } from "@/components/site-decors/search/examples";
import { SearchScene } from "@/components/site-decors/search/search-scene";
import { SearchTrust } from "@/components/site-decors/search/search-trust";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import "@/components/site-decors/site-decors.css";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { sharedAs } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.search;
const p = fr.search.page;

export const metadata: Metadata = {
  title: `${fr.nav.describeProject} — MENAO`,
  description: fr.meta.description,
  alternates: { canonical: "/recherche" },
  ...sharedAs("recherche", "/recherche"),
};

// Page statique (métiers mis en cache) ; la saisie est pré-remplie côté navigateur.
export const revalidate = 3600;

/**
 * Saisie du besoin (F-05, F-271, ADR 0467) au style du site : la pièce à rénover, le champ sur sa
 * fiche et le téléphone qui affiche « Ce que MENAO comprend », puis trois étapes, l'aide de MENAO et
 * les engagements. Ouverte avant le lancement : seul l'envoi aux artisans attend (ADR 0387), bloqué
 * à la vérification des critères (`requestStepOpen`).
 */
export default async function SearchPage() {
  const { trades } = await seoCatalog();
  return (
    <main className="sd-main">
      <SearchBridge>
        <SearchScene
          title={
            <div className="rh-title">
              <p className="rh-eyebrow">{t.tagline}</p>
              <h1 id="recherche">
                {frenchSpacing(t.titleStart)} {t.titleAccent}
              </h1>
              <p className="sd-lead">{frenchSpacing(p.intro)}</p>
            </div>
          }
        >
          <Suspense fallback={<NeedForm trades={trades} variant="search" />}>
            <NeedFormFromQuery trades={trades} variant="search" />
          </Suspense>
          <SearchExamples />
        </SearchScene>

        <div className="sd-sheet">
          <section aria-label={p.steps.label} className="sd-wrap pt-16 pb-14 lg:pt-28 lg:pb-24">
            <TapeSteps items={p.steps.items.map(({ title, body }) => ({ title, text: body }))} />
          </section>
          <SearchClara trades={trades} />
        </div>
        <SearchTrust />
      </SearchBridge>
    </main>
  );
}
