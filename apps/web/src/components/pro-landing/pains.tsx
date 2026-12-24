import { Check } from "lucide-react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { InView } from "./in-view";
import { Rolling } from "./rolling";

const t = fr.pro.landing;

/**
 * Suite du constat de la nuit (F-348) : les trois peines, rayées au défilement, et la réponse de
 * MENAO en face. Le titre de la partie est dans le décor, juste au-dessus.
 */
export function Pains() {
  return (
    <ul className="pl-grow mx-auto max-w-[80rem] px-5 sm:px-10">
      {t.pains.items.map((pain) => (
        <li
          key={pain.title}
          className="pl-pain grid gap-7 border-b border-foreground/12 py-12 lg:grid-cols-12 lg:items-end lg:gap-10 lg:py-[4.5rem]"
        >
          <div className="lg:col-span-7">
            <h3 className="text-[clamp(2.375rem,10.4vw,3.25rem)] leading-[1.02] font-bold tracking-[-0.04em] lg:text-[clamp(3.25rem,5.3vw,5.25rem)]">
              <span className="pl-strike">{frenchSpacing(pain.title)}</span>
            </h3>
            <p className="mt-4 max-w-[32rem] text-base leading-relaxed text-pretty text-muted-foreground lg:mt-6 lg:text-lg">
              {frenchSpacing(pain.text)}
            </p>
          </div>
          <div className="pl-answer flex flex-col gap-2 lg:col-span-5">
            <p className="flex items-center gap-2 font-semibold text-primary-strong">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary text-white">
                <Check aria-hidden="true" strokeWidth={3} className="size-3.5" />
              </span>
              {t.pains.solutionLabel}
            </p>
            <p className="font-display text-[1.5rem] leading-[1.18] font-semibold tracking-[-0.02em] text-balance lg:text-[1.875rem]">
              {frenchSpacing(pain.solution)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Les quatre engagements, en très grands chiffres : aucun chiffre inventé (ADR 0265). */
export function Proofs() {
  return (
    <InView amount={0.4} className="pl-grow mx-auto max-w-[80rem] px-5 pt-16 sm:px-10 lg:pt-24">
      <ul
        aria-label={t.proofStrip.label}
        className="grid grid-cols-2 gap-x-6 gap-y-12 lg:flex lg:justify-between lg:gap-x-8"
      >
        {t.proofStrip.items.map((item) => (
          <li key={item.label} className="flex flex-col gap-2 lg:gap-3">
            <Rolling
              value={item.value}
              proportional
              className="font-display text-[clamp(3rem,14.6vw,4.5rem)] leading-none font-bold tracking-[-0.055em] lg:text-[clamp(4.5rem,7.2vw,7rem)]"
            />
            <span className="max-w-[13rem] text-[0.9375rem] leading-snug font-medium text-balance text-label lg:text-lg">
              {item.label}
            </span>
          </li>
        ))}
      </ul>
    </InView>
  );
}
