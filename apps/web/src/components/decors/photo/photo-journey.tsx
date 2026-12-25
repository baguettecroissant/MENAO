import { ArrowRight, PhoneCall } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { frenchSpacing, keepTogether } from "@/lib/site/typography";
import { CALLBACK_HASH } from "../../pro-landing/callback-hash";
import { PhotoScene } from "./photo-scene";
import "./photo.css";
import { CHANTIER } from "./views";

const t = fr.pro.landing;
const j = t.journey;

/** Couleur du texte à chaque temps : à l'encre devant le mur clair, puis en blanc le soir venu. */
const TONES = ["ink", "ink", "light", "light", "light"] as const;
const tone = (k: number) => (TONES[k] === "ink" ? "text-foreground" : "text-white");

/**
 * Ouverture de la page /pro (F-348) : un appartement en travaux, la fenêtre ouverte sur les toits de
 * Nice, et le téléphone de l'artisan posé sur la table. La demande, le devis, le paiement, puis le
 * soir : un texte court à chaque temps. Tous les textes sont dans la page, le décor est décoratif.
 */
export function PhotoJourney() {
  return (
    <div data-opening={TONES[0]}>
      <PhotoScene scene={CHANTIER} cards={j.cards} clock={j.clock} tones={TONES}>
        <section aria-labelledby="pro-title" data-beat data-head={TONES[0]} className="h-svh">
          <div
            data-fade
            className={`photo-hero mx-auto flex h-full max-w-[1440px] flex-col items-center px-5 pt-[calc(4.75rem+3svh)] text-center sm:px-10 sm:pt-[calc(6rem+4svh)] 3xl:max-w-[2100px] ${tone(0)}`}
          >
            <h1
              id="pro-title"
              className="photo-title text-[clamp(2rem,min(10.4vw,5.9svh),2.875rem)] leading-[1.02] font-bold tracking-[-0.035em] text-balance"
            >
              <span className="block">{t.hero.titleLead}</span>
              <span className="block">{keepTogether(t.hero.titleAccent)}</span>
            </h1>
            <p className="photo-lead mt-[clamp(0.75rem,1.9svh,1.5rem)] max-w-[25rem] text-[clamp(0.9rem,4.1vw,1rem)] leading-snug text-balance sm:max-w-[30rem] sm:text-xl">
              {t.hero.short}
            </p>
            <div className="photo-actions mt-[clamp(1rem,2.8svh,2rem)] flex items-center gap-3">
              <Link
                href="/pro/inscription"
                className="group inline-flex min-h-13 items-center justify-center gap-2 rounded-button bg-primary-strong px-7 text-base font-bold whitespace-nowrap text-white shadow-[0_14px_34px_-10px_rgb(36_60_170/0.6)] transition hover:bg-[#2b45b8] focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none 3xl:min-h-16 3xl:px-9 3xl:text-xl"
              >
                {t.hero.signUp}
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
              <a
                href={`#${CALLBACK_HASH}`}
                className="inline-flex size-13 shrink-0 items-center justify-center gap-2 rounded-full border border-foreground/20 bg-white/70 text-base font-semibold whitespace-nowrap transition hover:bg-white focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none sm:w-auto sm:px-7 3xl:h-16 3xl:px-9 3xl:text-xl"
              >
                <PhoneCall aria-hidden="true" className="size-5 sm:size-4" />
                <span className="max-sm:sr-only">{t.hero.callback}</span>
              </a>
            </div>
          </div>
        </section>

        {t.campaign.benefits.slice(0, 3).map((benefit, i) => (
          <section
            key={benefit.title}
            aria-labelledby={`pro-etape-${i + 1}`}
            data-beat
            data-head={TONES[i + 1]}
            className="relative -mt-[25svh] h-[145svh]"
          >
            <div data-hold="">
              <div className="photo-row sticky top-0 mx-auto flex h-svh max-w-[1440px] items-start px-5 pt-[6.25rem] sm:px-10 sm:pt-[8rem] 3xl:max-w-[2100px]">
                <div
                  data-fade
                  className={`photo-step mx-auto flex max-w-[24rem] flex-col gap-3 text-center ${tone(i + 1)}`}
                >
                  <h2
                    id={`pro-etape-${i + 1}`}
                    className="photo-subtitle text-[clamp(1.75rem,7.6vw,2.375rem)] leading-[1.04] font-bold tracking-[-0.03em] text-balance"
                  >
                    {frenchSpacing(benefit.title)}
                  </h2>
                  <p className="photo-text text-base leading-relaxed text-pretty sm:text-lg">
                    {frenchSpacing(benefit.text)}
                  </p>
                </div>
              </div>
            </div>
          </section>
        ))}

        <section
          aria-labelledby="pro-pains"
          data-beat
          data-head={TONES[4]}
          className="relative -mt-[25svh] h-[145svh]"
        >
          <div data-hold="">
            <div className="photo-row sticky top-0 mx-auto flex h-svh max-w-[1440px] items-start px-5 pt-[7rem] sm:px-10 3xl:max-w-[2100px]">
              <div
                data-fade
                className={`photo-step mx-auto flex max-w-[24rem] flex-col gap-4 text-center ${tone(4)}`}
              >
                <h2
                  id="pro-pains"
                  className="photo-subtitle text-[clamp(2rem,8.6vw,2.75rem)] leading-[1.03] font-bold tracking-[-0.035em] text-balance"
                >
                  {frenchSpacing(t.pains.title)}
                </h2>
                <p className="photo-text text-lg text-balance">{frenchSpacing(t.pains.subtitle)}</p>
              </div>
            </div>
          </div>
        </section>
        {/* Place du bloc suivant, qui recouvre la nuit. */}
        <div aria-hidden="true" className="h-svh" />
      </PhotoScene>
    </div>
  );
}
