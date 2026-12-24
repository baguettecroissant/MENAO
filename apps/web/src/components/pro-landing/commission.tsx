import { Check } from "lucide-react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { CommissionCalculator } from "./commission-calculator";
import { Headline } from "./headline";

const t = fr.pro.landing.commission;

/** « Zéro commission » (F-348) : la promesse à gauche, le simulateur à droite. */
export function Commission({ subscriptionCents }: { subscriptionCents: number }) {
  return (
    <section
      aria-labelledby="pro-commission"
      data-head="light"
      className="bg-foreground text-white"
    >
      <div className="pl-grow mx-auto grid max-w-[80rem] items-center gap-12 px-4 py-20 sm:px-10 lg:grid-cols-2 lg:gap-20 lg:py-36">
        <div className="flex flex-col gap-8 max-sm:px-1">
          <Headline id="pro-commission" title={t.title} />
          <p className="max-w-[34rem] text-lg leading-relaxed text-pretty text-white/85">
            {frenchSpacing(t.text)}
          </p>
          <ul className="flex flex-col gap-4 text-lg font-medium">
            {t.bullets.map((bullet) => (
              <li key={bullet} className="flex items-center gap-3.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary">
                  <Check aria-hidden="true" strokeWidth={3} className="size-4" />
                </span>
                {bullet}
              </li>
            ))}
          </ul>
        </div>
        <CommissionCalculator subscriptionCents={subscriptionCents} />
      </div>
    </section>
  );
}
