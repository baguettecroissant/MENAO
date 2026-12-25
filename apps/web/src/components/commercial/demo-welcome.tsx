import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { StreetCard } from "@/components/commercial/street/street";
import { RealObject } from "@/components/objects/objects";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.commercialDemo.welcome;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/**
 * Accueil de la démo (maquette du lot 57, ADR 0344) : ce que voit le visiteur, trois chiffres et
 * six raccourcis vers les vrais écrans, remplis de données fictives. Les chiffres sont ceux du
 * portefeuille d'exemple (ADR 0544), donc les mêmes que dans « Gains ».
 */
export function DemoWelcome({
  copilotHref,
  figures: f,
  now,
}: {
  copilotHref: string;
  figures: {
    signups: number;
    signupsMonth: number;
    validated: number;
    validatedMonth: number;
    subscribedMonth: number;
    monthCents: number;
  };
  now: string;
}) {
  const figures = [
    [t.figures.signups, String(f.signups), t.figures.thisMonth(f.signupsMonth)],
    [t.figures.validated, String(f.validated), t.figures.thisMonth(f.validatedMonth)],
    [
      t.figures.gains,
      euros.format(f.monthCents / 100),
      t.figures.gainsHint(f.validatedMonth, f.subscribedMonth),
    ],
  ] as const;
  const tiles = [
    { object: "ephemeride", text: t.tiles.day, href: "/commercial/journee" },
    { object: "carte_routiere", text: t.tiles.prospects, href: "/commercial/prospects" },
    { object: "carnet", text: t.tiles.copilot, href: copilotHref },
    { object: "recu", text: t.tiles.results, href: "/commercial/resultats" },
    { object: "combine", text: t.tiles.guide, href: "/commercial/guide/entrainement" },
    { object: "cartes", text: t.tiles.code, href: "#mon-code" },
  ] as const;
  return (
    <>
      {/* La rue des ateliers (ADR 0538) : deux rideaux déjà levés, le scooter devant le troisième. */}
      <section className="overflow-clip rounded-card shadow-card">
        <StreetCard done={2} target={null} now={now}>
          <div className="flex flex-col gap-4 px-5 py-6 sm:px-8 sm:py-8">
            <span className="text-sm font-semibold opacity-80">{t.eyebrow}</span>
            <h1 className="max-w-4xl font-display text-[1.75rem] leading-[1.1] font-bold tracking-tight text-balance sm:text-[2.5rem]">
              {t.title}
            </h1>
            <p className="max-w-3xl text-[0.9375rem] leading-relaxed opacity-90 sm:text-base">
              {frenchSpacing(t.text)}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={"/commercial/journee" as Route}
                className={buttonClasses({ block: false })}
              >
                {t.start}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href={"/commercial/resultats" as Route}
                className={`${buttonClasses({ variant: "secondary", block: false })} !text-foreground`}
              >
                {t.results}
              </Link>
            </div>
          </div>
        </StreetCard>
      </section>
      <ul className="grid grid-cols-1 overflow-hidden rounded-card bg-surface shadow-card sm:grid-cols-3">
        {figures.map(([label, value, hint]) => (
          <li
            key={label}
            className="flex flex-col gap-1 border-border px-5 py-4 not-first:border-t sm:not-first:border-t-0 sm:not-first:border-l"
          >
            <span className="text-sm font-semibold text-label">{label}</span>
            <b className="text-[2rem] leading-none font-bold tracking-tight">{value}</b>
            <span className="text-[0.8125rem] text-muted-foreground">{hint}</span>
          </li>
        ))}
      </ul>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t.seeTitle}</h2>
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {tiles.map(({ object, text: [title, detail], href }) => (
            <li key={title}>
              <Link
                href={href as Route}
                className="group flex h-full items-center gap-4 rounded-card bg-surface p-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] sm:p-5"
              >
                <RealObject name={object} className="size-16" />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b>{title}</b>
                  <span className="text-[0.8438rem] leading-snug text-muted-foreground">
                    {detail}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
