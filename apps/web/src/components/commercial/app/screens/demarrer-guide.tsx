"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useMemo } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { ObjectionCoach } from "@/components/commercial/coach/objection-coach";
import { CallGuide } from "@/components/commercial/guide/call-guide";
import { CheckList } from "@/components/commercial/guide/check-list";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { GuideBody } from "@/components/site/guide-body";
import {
  COMMERCIAL_GUIDE,
  COMMERCIAL_GUIDE_GROUPS,
  type CommercialGuideSection,
} from "@/content/commercial/guide";
import type { GuideBlock } from "@/content/guides";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { frenchSpacing } from "@/lib/site/typography";

/**
 * Guide terrain des commerciaux (F-65, ADR 0205 ; refait par F-464, ADR 0627), affiché par le
 * navigateur (ADR 0418) : le texte est dans ce code chargé à part. Les rubriques sont rangées par
 * moment ; « objections » et « appels types » sont de vrais outils, pas des textes à relire.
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

type Section = CommercialGuideSection;
const GROUPS = COMMERCIAL_GUIDE_GROUPS.map((group) => ({
  key: group.key,
  sections: group.slugs
    .map((slug) => COMMERCIAL_GUIDE.find((s) => s.slug === slug))
    .filter((s): s is Section => Boolean(s)),
}));
/** Ordre de lecture : celui des groupes. */
const ORDER = GROUPS.flatMap((g) => g.sections);

const card =
  "rounded-card bg-surface shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

export function GuideScreen() {
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-app flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        <nav aria-label={t.listLabel} className="flex flex-col gap-8">
          {GROUPS.map((group) => (
            <section key={group.key} className="flex flex-col gap-3 lg:gap-4">
              <h2
                id={`groupe-${group.key}`}
                className="font-display text-[1.25rem] font-bold tracking-[-0.02em]"
              >
                {t.groups[group.key]}
              </h2>
              <ul
                aria-labelledby={`groupe-${group.key}`}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3"
              >
                {group.sections.map((section) => (
                  <li key={section.slug}>
                    <Link
                      href={`/commercial/guide/${section.slug}`}
                      className={`${card} flex h-full items-center gap-4 p-4 sm:gap-5 sm:p-5`}
                    >
                      <RealObject name={objectOf(section.slug)} className="size-16 sm:size-20" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-[1.0625rem] leading-snug font-bold sm:text-lg">
                          {section.title}
                        </span>
                        <span className="text-sm leading-snug text-muted-foreground">
                          {frenchSpacing(section.summary)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <ul aria-label={training.label}>
          <li>
            <Link
              href="/commercial/guide/entrainement"
              className={`${card} flex items-center gap-4 p-4 sm:gap-7 sm:px-8 sm:py-6`}
            >
              <RealObject name="casque" className="size-20 sm:size-28" />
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
      </div>
    </main>
  );
}

/** Le prénom et le code du commercial prennent leur place dans les textes à dire. */
function fill<T>(value: T, names: Record<string, string | null | undefined>): T {
  if (typeof value === "string") {
    return value.replace(/\{([^}]+)\}/g, (whole, key: string) => names[key] ?? whole) as T;
  }
  if (Array.isArray(value)) return value.map((v) => fill(v, names)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, names)])) as T;
  }
  return value;
}

type Part = { id: string | null; title: string | null; blocks: GuideBlock[] };

/** Une carte par partie : ce qui suit chaque intertitre. */
function split(blocks: readonly GuideBlock[]): Part[] {
  const parts: Part[] = [];
  for (const block of blocks) {
    if (block.type === "h2") parts.push({ id: block.id, title: block.text, blocks: [] });
    else if (parts.length) parts[parts.length - 1]?.blocks.push(block);
    else parts.push({ id: null, title: null, blocks: [block] });
  }
  return parts;
}

function Parts({ parts }: { parts: readonly Part[] }) {
  return parts.map((part, i) => (
    <section
      key={part.id ?? i}
      id={part.id ?? undefined}
      className="flex scroll-mt-24 flex-col gap-4 rounded-card bg-surface p-5 shadow-card sm:p-8"
    >
      {part.title && (
        <h2 className="font-display text-[1.375rem] leading-tight font-bold tracking-tight text-balance sm:text-[1.625rem]">
          {frenchSpacing(part.title)}
        </h2>
      )}
      <GuideBody
        blocks={part.blocks}
        checkList={(name, items) => <CheckList name={name} items={items} />}
      />
    </section>
  ));
}

/** Rubriques à gauche sur grand écran : on passe de l'une à l'autre sans revenir au sommaire. */
function Rail({ current, parts }: { current: Section; parts: readonly Part[] }) {
  const anchors = parts.filter((p) => p.id && p.title);
  return (
    <nav
      aria-label={t.listLabel}
      className="sticky top-6 flex max-h-[calc(100dvh-3rem)] flex-col gap-5 overflow-y-auto max-lg:hidden"
    >
      {GROUPS.map((group) => (
        <div key={group.key} className="flex flex-col gap-1">
          <p className="px-3 text-[0.8125rem] font-semibold text-muted-foreground">
            {t.groups[group.key]}
          </p>
          <ul className="flex flex-col">
            {group.sections.map((section) => {
              const on = section.slug === current.slug;
              return (
                <li key={section.slug}>
                  <Link
                    href={`/commercial/guide/${section.slug}`}
                    aria-current={on ? "page" : undefined}
                    className={`flex min-h-10 items-center rounded-xl px-3 py-2 text-[0.9375rem] leading-snug focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                      on ? "bg-surface font-bold shadow-card" : "font-medium hover:bg-surface/70"
                    }`}
                  >
                    {section.title}
                  </Link>
                  {on && anchors.length > 1 && (
                    <ul aria-label={t.contents} className="my-1 ml-3 border-l border-border">
                      {anchors.map((part) => (
                        <li key={part.id}>
                          <a
                            href={`#${part.id}`}
                            className="block px-3 py-1.5 text-sm leading-snug text-label hover:text-primary-strong"
                          >
                            {frenchSpacing(part.title ?? "")}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Une rubrique du guide terrain, avec la rubrique précédente et la suivante. */
export function GuideSectionScreen({ params }: ScreenProps) {
  const { data: me } = useQuery(commercialQuery("objection"));
  const index = ORDER.findIndex((s) => s.slug === params.slug);
  const current = ORDER[index];
  const firstName = me?.firstName ?? null;
  const code = me?.code ?? null;
  const parts = useMemo(
    () => split(fill(current?.body ?? [], { "votre prénom": firstName, "votre code": code })),
    [current, firstName, code],
  );
  if (!current) notFound();
  const previous = ORDER[index - 1];
  const next = ORDER[index + 1];
  const isCalls = current.slug === "scripts";
  const isObjections = current.slug === "objections";
  // Le tableau des objections et le texte des appels servent à l'IA : à l'écran, les outils.
  const shown = isCalls
    ? []
    : isObjections
      ? parts.filter((p) => p.id && p.id !== "fiche-objections")
      : parts;

  return (
    <main className="bg-background">
      <div className="mx-auto grid w-full max-w-app grid-cols-1 items-start gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-10 xl:grid-cols-[17rem_minmax(0,1fr)] xl:gap-10 3xl:grid-cols-[20rem_minmax(0,1fr)] 3xl:gap-14">
        <Rail current={current} parts={shown} />
        <article className="flex min-w-0 flex-col gap-6">
          <Link
            href="/commercial/guide"
            className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground lg:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
          <div className="flex items-center gap-4 sm:gap-6">
            <RealObject name={objectOf(current.slug)} className="size-16 sm:size-24" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.5rem]">{current.title}</h1>
              <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">
                {frenchSpacing(current.summary)}
              </p>
            </div>
          </div>
          {isCalls && <CallGuide firstName={firstName} />}
          {isObjections && (
            <section id="fiche-objections" className="scroll-mt-24">
              <ObjectionCoach code={code} />
            </section>
          )}
          {shown.length > 0 && (
            <div
              className={
                shown.length > 2
                  ? "flex flex-col gap-4 sm:gap-5 3xl:block 3xl:columns-2 3xl:gap-6 3xl:*:mb-6 3xl:*:break-inside-avoid"
                  : "flex flex-col gap-4 sm:gap-5"
              }
            >
              <Parts parts={shown} />
            </div>
          )}
          <nav
            aria-label={`${t.previous}, ${t.next.toLowerCase()}`}
            className="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-between"
          >
            {previous ? (
              <Link
                href={`/commercial/guide/${previous.slug}`}
                className={`${card} flex flex-col gap-0.5 px-5 py-3.5`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  {t.previous}
                </span>
                <span className="font-semibold">{previous.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                href={`/commercial/guide/${next.slug}`}
                className={`${card} flex flex-col gap-0.5 px-5 py-3.5 text-right`}
              >
                <span className="inline-flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                  {t.next}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </span>
                <span className="font-semibold">{next.title}</span>
              </Link>
            )}
          </nav>
        </article>
      </div>
    </main>
  );
}
