import { ShieldCheck } from "lucide-react";
import { BrowserMockup } from "@/components/site/device-mockups";
import { StoreBadges } from "@/components/site/store-badges";
import { fr } from "@/i18n/fr";
import { WEB_SCREENS } from "@/lib/site/app-screens";
import { frenchSpacing } from "@/lib/site/typography";
import { Headline } from "./headline";
import { ScreenPhone } from "./screen-phone";
import chantier from "./screens/chantier.webp";
import { RequestDemo, TOOL_DEMOS, VoiceDemo } from "./tool-demos";

const t = fr.pro.landing.features;
const screens = fr.site.mockups.screens;
const cardTitle =
  "text-[1.75rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance sm:text-[2.25rem]";

/** « Tout-en-un » (F-348) : le produit en grand, puis une démonstration par outil. */
export function Tools() {
  return (
    <section aria-labelledby="pro-features" className="overflow-x-clip pt-24 lg:pt-40">
      <div className="pl-grow px-5 sm:px-10">
        <Headline id="pro-features" title={t.title} subtitle={t.subtitle} align="center" />
        <StoreBadges className="mt-7 justify-center lg:mt-9" />
      </div>

      <div className="pl-grow pl-devices relative mx-auto mt-12 max-w-[76rem] px-4 pb-6 sm:px-10 lg:mt-16">
        <div className="pl-tilt">
          <BrowserMockup src={WEB_SCREENS.pro} alt={screens.webPro} />
        </div>
        <div className="absolute right-2 bottom-0 w-[27%] sm:right-6 lg:-right-2 lg:w-[21%]">
          <div className="pl-tilt-phone">
            <ScreenPhone screen={chantier} alt={screens.proChantier} />
          </div>
        </div>
      </div>

      <div className="pl-grow mx-auto mt-14 grid max-w-[80rem] gap-4 px-4 sm:px-10 lg:mt-20 lg:grid-cols-12 lg:gap-5">
        <article
          aria-labelledby="pro-feature-voice"
          className="flex flex-col gap-8 rounded-[2rem] bg-surface p-6 sm:p-10 lg:col-span-7 lg:gap-10"
        >
          <div className="flex flex-col gap-4">
            <h3 id="pro-feature-voice" className={cardTitle}>
              {frenchSpacing(t.voice.title)}
            </h3>
            <p className="max-w-[36rem] text-base leading-relaxed text-pretty text-label lg:text-lg">
              {frenchSpacing(t.voice.text)}
            </p>
            <p className="flex items-start gap-2 font-medium text-primary-strong">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              {frenchSpacing(t.voice.promise)}
            </p>
          </div>
          <div className="mt-auto">
            <VoiceDemo />
          </div>
        </article>
        <article
          aria-labelledby="pro-feature-request"
          className="flex flex-col gap-8 overflow-hidden rounded-[2rem] bg-[#d5e0ff] px-6 pt-6 sm:px-10 sm:pt-10 lg:col-span-5"
        >
          <div className="flex flex-col gap-4">
            <h3 id="pro-feature-request" className={cardTitle}>
              {frenchSpacing(t.request.title)}
            </h3>
            <p className="text-base leading-relaxed text-pretty text-foreground/80 lg:text-lg">
              {frenchSpacing(t.request.text)}
            </p>
          </div>
          <div className="mt-auto">
            <RequestDemo />
          </div>
        </article>
      </div>

      <ul className="pl-grow mx-auto mt-4 grid max-w-[80rem] gap-4 px-4 sm:grid-cols-2 sm:px-10 lg:mt-5 lg:grid-cols-3 lg:gap-5">
        {t.items.map((item, i) => {
          const Demo = TOOL_DEMOS[i];
          const blue = i === 1;
          return (
            <li
              key={item.title}
              className={`flex flex-col gap-6 rounded-[2rem] p-3 pb-7 ${blue ? "bg-primary-strong text-white" : "bg-surface"}`}
            >
              {Demo && <Demo />}
              <div className="flex flex-col gap-2 px-4">
                <h3 className="text-[1.375rem] leading-tight font-bold tracking-[-0.02em]">
                  {item.title}
                </h3>
                <p
                  className={`text-[0.9375rem] leading-relaxed text-pretty sm:text-base ${blue ? "text-white/90" : "text-label"}`}
                >
                  {frenchSpacing(item.text)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
