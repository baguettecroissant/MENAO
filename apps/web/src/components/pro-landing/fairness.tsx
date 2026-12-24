import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { LevelPhoto } from "../decors/page/level-photo";
import { Headline } from "./headline";

const t = fr.pro.landing.fairness;

/** « Un réseau juste » (F-348) : un niveau à bulle qui se met d'aplomb, et trois règles. */
export function Fairness() {
  return (
    <section aria-labelledby="pro-fairness" className="overflow-x-clip py-24 lg:py-40">
      <div className="pl-grow mx-auto grid max-w-[80rem] gap-10 px-5 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-12">
        <div className="flex flex-col">
          <Headline id="pro-fairness" title={t.title} subtitle={t.subtitle} />
          {/* Sur téléphone, le décor sépare la promesse de ses trois preuves. */}
          <div className="mt-9 lg:hidden">
            <LevelPhoto />
          </div>
          <ul className="mt-6 flex flex-col lg:mt-12">
            {t.items.map((item) => (
              <li
                key={item.title}
                className="flex flex-col gap-2 border-t border-foreground/12 py-6 lg:py-7"
              >
                <h3 className="text-[1.375rem] leading-tight font-bold tracking-[-0.02em] lg:text-2xl">
                  {frenchSpacing(item.title)}
                </h3>
                <p className="text-base leading-relaxed text-pretty text-label lg:text-lg">
                  {frenchSpacing(item.text)}
                </p>
              </li>
            ))}
          </ul>
          <TextLink href="/criteres-de-classement" className="self-start">
            {t.criteria}
          </TextLink>
        </div>
        <div className="hidden lg:block">
          <div className="sticky top-[14svh]">
            <LevelPhoto />
          </div>
        </div>
      </div>
    </section>
  );
}
