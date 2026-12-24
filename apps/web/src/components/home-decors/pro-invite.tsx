import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../decors/page/shot";

const t = fr.site.proTeaser;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Encart « Vous êtes artisan ? » (F-01) : le décor de la page pro, juste derrière la porte. */
export function ProInvite({
  shot,
  price,
  tone,
}: {
  shot: Shot;
  /** Formule d'entrée, lue dans la table des formules (ADR 0264). */
  price: { cents: number; plan: string } | null;
  tone: "ink" | "light";
}) {
  return (
    <section aria-labelledby="home-pro" className="px-2 sm:px-3">
      <div className="hi-frame" data-tone={tone} data-head={tone}>
        <picture>
          <source media="(min-width: 64rem)" srcSet={shot.wide.src} />
          <img src={shot.tall.src} alt="" loading="lazy" decoding="async" className="hi-photo" />
        </picture>
        <span aria-hidden="true" className="hi-veil" />
        <div className="hi-text">
          <p className="text-lg font-semibold lg:text-xl">{t.eyebrow}</p>
          <h2 id="home-pro" className="hh-title pl-rise">
            {frenchSpacing(t.title)}
          </h2>
          <p className="hh-lead">{frenchSpacing(t.text)}</p>
          {price && (
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-4xl leading-none font-bold tracking-tight lg:text-5xl">
                {t.price(euros.format(price.cents / 100))}
              </span>
              <span>{t.priceUnit(price.plan)}</span>
            </p>
          )}
          <ul className="flex flex-col gap-2 font-semibold sm:flex-row sm:flex-wrap sm:gap-x-6">
            {t.points.map((point) => (
              <li key={point} className="flex items-center gap-2">
                <Check aria-hidden="true" strokeWidth={3} className="size-4 shrink-0" />
                {point}
              </li>
            ))}
          </ul>
          <Link href="/pro" className="hi-button group">
            {t.action}
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
