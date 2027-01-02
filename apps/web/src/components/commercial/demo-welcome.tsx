import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { StreetCard } from "@/components/commercial/street/street";
import { RealObject } from "@/components/objects/objects";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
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
      {/* Titre hors de la carte : au téléphone, la première ligne laisse la place aux icônes (F-462). */}
      <div className="flex flex-col gap-2 lg:gap-1.5">
        <span className="flex min-h-9 items-center text-[0.8125rem] font-medium text-muted-foreground lg:min-h-0">
          {t.eyebrow}
        </span>
        <h1 className="text-[2rem] leading-[1.05] text-balance sm:text-[2.5rem]">{t.title}</h1>
      </div>
      {/* La rue des ateliers (ADR 0538) : deux rideaux déjà levés, le scooter devant le troisième. */}
      <section className="overflow-clip rounded-card shadow-card">
        <StreetCard done={2} target={null} now={now}>
          <div className="flex flex-col gap-4 px-5 py-5 sm:px-8 sm:py-7">
            <p className="max-w-3xl text-[0.9375rem] leading-relaxed opacity-90 sm:text-base">
              {frenchSpacing(t.text)}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={"/commercial/journee" as AnyRoute}
                className={buttonClasses({ block: false })}
              >
                {t.start}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href={"/commercial/resultats" as AnyRoute}
                className={`${buttonClasses({ variant: "secondary", block: false })} !text-foreground`}
              >
                {t.results}
              </Link>
            </div>
          </div>
        </StreetCard>
      </section>
      <ul className="grid grid-cols-3 overflow-hidden rounded-card bg-surface shadow-card">
        {figures.map(([label, value, hint]) => (
          <li
            key={label}
            className="flex min-w-0 flex-col gap-1 border-border px-3 py-3.5 not-first:border-l sm:px-5 sm:py-4"
          >
            <span className="text-sm font-semibold text-label">{label}</span>
            <b className="text-[1.375rem] leading-none font-bold tracking-tight whitespace-nowrap sm:text-[2rem]">
              {value}
            </b>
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
                href={href as AnyRoute}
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
