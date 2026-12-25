"use client";

import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ScreenProps } from "@/components/app/screens";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { GuideBody } from "@/components/site/guide-body";
import { COMMERCIAL_GUIDE } from "@/content/commercial/guide";
import { fr } from "@/i18n/fr";

/**
 * Guide terrain des commerciaux, affiché par le navigateur (navigation sans serveur, ADR 0418) :
 * aucune donnée à lire, le texte est dans ce code chargé à part (environ 50 Ko, 15 Ko compressés),
 * comme dans les anciennes pages.
 */

const t = fr.commercialSpace.guide;
const training = fr.commercialTraining.guideRow;

/** Objet de chaque rubrique (ADR 0538) ; le carnet pour une rubrique nouvelle. */
const SECTION_OBJECTS: Record<string, ObjectName> = {
  telephone: "telephone",
  parcours: "carte_routiere",
  journee: "ephemeride",
  demo: "tablette",
  scripts: "combine",
  objections: "micro",
  supports: "cartes",
  regles: "chemise",
  offre: "recu",
};
const objectOf = (slug: string) => SECTION_OBJECTS[slug] ?? "carnet";

/**
 * Guide terrain des commerciaux (F-65, ADR 0205) : une rubrique par page, lisible au téléphone ;
 * en tête, le simulateur d'entraînement (ADR 0224).
 */
export function GuideScreen() {
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        {/* Refonte « Nette » (ADR 0260) : l'entraînement en grande carte, les rubriques en cartes. */}
        <ul aria-label={training.label}>
          <li>
            <Link
              href="/commercial/guide/entrainement"
              className="group flex items-center gap-4 rounded-card bg-surface p-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none sm:gap-7 sm:px-8 sm:py-6"
            >
              <RealObject name="combine" className="size-20 sm:size-28" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-display text-lg leading-snug font-bold tracking-tight sm:text-[1.625rem]">
                  {training.title}
                </span>
                <span className="text-sm text-muted-foreground sm:text-base">
                  {training.detail}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        </ul>
        <nav aria-label={t.listLabel}>
          <ul
            aria-label={t.listLabel}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3"
          >
            {COMMERCIAL_GUIDE.map((section) => (
              <li key={section.slug}>
                <Link
                  href={`/commercial/guide/${section.slug}`}
                  className="group flex h-full items-start gap-4 rounded-card bg-surface p-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:p-5"
                >
                  <RealObject name={objectOf(section.slug)} className="size-14 sm:size-16" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-[1.0625rem] leading-snug font-bold">{section.title}</span>
                    <span className="text-sm text-muted-foreground">{section.summary}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}

/** Une rubrique du guide terrain (ADR 0205), avec la rubrique précédente et la suivante. */
export function GuideSectionScreen({ params }: ScreenProps) {
  const index = COMMERCIAL_GUIDE.findIndex((s) => s.slug === params.slug);
  const current = COMMERCIAL_GUIDE[index];
  if (!current) notFound();
  const previous = COMMERCIAL_GUIDE[index - 1];
  const next = COMMERCIAL_GUIDE[index + 1];

  return (
    <main className="bg-background">
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href="/commercial/guide"
          className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex items-center gap-5">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
              {current.title}
            </h1>
            <p className="text-muted-foreground">{current.summary}</p>
          </div>
          <RealObject name={objectOf(current.slug)} className="size-28 max-sm:hidden!" />
        </div>
        <GuideBody blocks={current.body} />
        <nav
          aria-label={t.listLabel}
          className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between"
        >
          {previous ? (
            <Link
              href={`/commercial/guide/${previous.slug}`}
              className="flex flex-col gap-0.5 rounded-card border border-border bg-surface px-4 py-3 hover:bg-background"
            >
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                {t.previous}
              </span>
              <span className="font-medium">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              href={`/commercial/guide/${next.slug}`}
              className="flex flex-col gap-0.5 rounded-card border border-border bg-surface px-4 py-3 text-right hover:bg-background"
            >
              <span className="inline-flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                {t.next}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </span>
              <span className="font-medium">{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
    </main>
  );
}
