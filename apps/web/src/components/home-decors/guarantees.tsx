import { BadgeCheck, Check, Droplet } from "lucide-react";
import type { CSSProperties } from "react";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../decors/page/shot";
import { InView } from "../pro-landing/in-view";

const t = fr.site.guarantees;
/** L'artisan d'exemple des écrans et des cartes du décor. */
const ARTISAN = fr.home.storyCards[0]!;

/** Fiche d'un artisan d'exemple : les contrôles se cochent un à un, puis le badge apparaît. */
function CheckedCard({ controls }: { controls: readonly string[] }) {
  return (
    <InView amount={0.6} className="hg-card">
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#12303f] text-[#6fc7e8]"
        >
          <Droplet className="size-6 fill-current" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg leading-tight font-bold">{ARTISAN.strong}</p>
          <p className="text-sm text-label">{ARTISAN.soft}</p>
        </div>
        <span
          className="pl-pop flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white"
          style={{ "--d": 350 + controls.length * 260 } as CSSProperties}
        >
          <BadgeCheck aria-label={ARTISAN.title} className="size-6" />
        </span>
      </div>
      <p className="mt-5 text-sm font-semibold text-label">{fr.home.controlsTitle}</p>
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {controls.map((control, k) => (
          <li key={control} className="flex items-center gap-3 font-semibold">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-border">
              <span
                className="pl-pop -m-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-white"
                style={{ "--d": 250 + k * 260 } as CSSProperties}
              >
                <Check aria-hidden="true" strokeWidth={3.5} className="size-3.5" />
              </span>
            </span>
            {control}
          </li>
        ))}
      </ul>
    </InView>
  );
}

/** « La confiance, ça se vérifie » : la photo, la fiche contrôlée, puis les quatre règles. */
export function Guarantees({
  id = "home-guarantees",
  shot,
  controls,
}: {
  id?: string;
  shot: Shot;
  controls: readonly string[];
}) {
  return (
    <section aria-labelledby={id} className="hg-scene pt-24 lg:pt-40">
      <div className="hg-top" data-head="ink">
        <div className="hg-frame">
          <picture>
            <source media="(min-width: 64rem)" srcSet={shot.wide.src} />
            <img src={shot.tall.src} alt="" loading="lazy" decoding="async" className="hg-photo" />
          </picture>
        </div>
        <div className="hg-head">
          <h2 id={id} className="hh-title pl-rise">
            {frenchSpacing(t.title)}
          </h2>
          <p className="hh-lead pl-rise">{frenchSpacing(t.subtitle)}</p>
        </div>
      </div>
      <div className="hg-bottom">
        <CheckedCard controls={controls} />
        <div className="hg-rules">
          <ul className="grid sm:grid-cols-2 sm:gap-x-12">
            {t.items.map((item) => (
              <li
                key={item.title}
                className="flex flex-col gap-2 border-b border-foreground/15 py-7 last:border-0 sm:nth-last-2:border-0"
              >
                <h3 className="font-display text-[1.375rem] leading-tight font-bold tracking-[-0.02em] text-balance lg:text-2xl">
                  {frenchSpacing(item.title)}
                </h3>
                <p className="leading-relaxed text-pretty text-label lg:text-lg lg:leading-relaxed">
                  {frenchSpacing(item.text)}
                </p>
              </li>
            ))}
          </ul>
          <TextLink href="/garanties" className="mt-3 inline-flex">
            {t.more}
          </TextLink>
        </div>
      </div>
    </section>
  );
}
