import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { SceneHero } from "../scene-hero";
import { SITE } from "../shots";
import { HOUSES } from "./houses";
import { TRADE_SHOTS } from "./shots";
import { TradeVisit } from "./trade-visit";

/** Les prestations d'un métier : une ligne chacune, en plus grand quand il y en a peu. */
export function TradeWorks({ works }: { works: readonly { code: string; label: string }[] }) {
  return (
    <ul className="tv-works" data-few={works.length < 4 || undefined}>
      {works.map((work) => (
        <li key={work.code}>
          <Check aria-hidden="true" strokeWidth={3} />
          {work.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Haut des pages métier, métier × ville et Pro par métier (F-02) : la maison du métier. Avec
 * `works`, on passe sa porte au défilement et les prestations s'écrivent sur le mur du chantier. Un
 * métier ajouté au catalogue sans maison garde un haut de page complet, sur le chantier de /pro.
 */
export function TradeHead({
  id,
  code,
  label,
  title,
  intro,
  breadcrumbs,
  cta,
  hint,
  chips,
  works,
}: {
  id: string;
  code: string;
  label: string;
  title: string;
  intro: string;
  breadcrumbs: readonly Crumb[];
  cta: { href: string; label: string };
  hint?: string;
  /** Pastilles sous le chapeau (pages métier × ville, ADR 0268). */
  chips?: readonly string[];
  works?: { title: string; subtitle: string; items: readonly { code: string; label: string }[] };
}) {
  const button = (
    <ButtonLink href={cta.href as AnyRoute} size="lg">
      {cta.label}
      <ArrowRight aria-hidden="true" className="size-4" />
    </ButtonLink>
  );
  const list = works && works.items.length > 0 && (
    <>
      <h2
        id={`${code}-works`}
        className="hh-title"
        data-long={works.title.length > 40 || undefined}
      >
        {frenchSpacing(works.title)}
      </h2>
      <p className="hh-lead">{frenchSpacing(works.subtitle)}</p>
      <TradeWorks works={works.items} />
    </>
  );
  if (!HOUSES[code] || !TRADE_SHOTS[code])
    return (
      <>
        <SceneHero
          id={id}
          title={title}
          subtitle={intro}
          breadcrumbs={breadcrumbs}
          actions={button}
          shot={SITE}
          wall="204 187 171"
          size="short"
          wideAt="50% 16%"
          tallAt="50% 66%"
        />
        {list && (
          <section aria-labelledby={`${code}-works`} className="sd-sheet pt-16 lg:pt-28">
            <div className="sd-wrap flex flex-col gap-4">{list}</div>
          </section>
        )}
      </>
    );
  return (
    <TradeVisit code={code} label={label} inside={list || undefined}>
      <Breadcrumbs items={breadcrumbs} />
      <h1 id={id} className="sd-title">
        {frenchSpacing(title)}
      </h1>
      <p className="sd-lead">{frenchSpacing(intro)}</p>
      {chips && chips.length > 0 && (
        <ul className="tv-chips">
          {chips.map((item) => (
            <li key={item}>
              <Check aria-hidden="true" className="size-3.5 text-success" strokeWidth={3} />
              {item}
            </li>
          ))}
        </ul>
      )}
      <div className="sd-actions">{button}</div>
      {hint && <p className="tv-hint">{hint}</p>}
    </TradeVisit>
  );
}

/** Lien vers la page du même métier, côté artisan ou côté particulier. */
export function OtherSide({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href as AnyRoute}
      className="group inline-flex items-center gap-2 rounded-sm text-lg leading-snug font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none"
    >
      <span className="text-pretty">{children}</span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
