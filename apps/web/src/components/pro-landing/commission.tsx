import { Check } from "lucide-react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { Headline } from "./headline";

const t = fr.pro.landing.commission;

/** « Zéro commission » (F-348) : le titre à gauche, la promesse à droite. */
export function Commission() {
  return (
    <section
      aria-labelledby="pro-commission"
      data-head="light"
      className="bg-foreground text-white"
    >
      <div className="pl-grow mx-auto grid max-w-[80rem] items-center gap-8 px-5 py-20 sm:px-10 lg:grid-cols-2 lg:gap-20 lg:py-36">
        <Headline id="pro-commission" title={t.title} />
        <div className="flex flex-col gap-8">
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
      </div>
    </section>
  );
}
