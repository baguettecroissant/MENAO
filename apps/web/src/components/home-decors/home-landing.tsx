import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { FaqJsonLd, FaqList, type FaqItem } from "@/components/site/faq-list";
import { JsonLd } from "@/components/site/json-ld";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { StoreBadges } from "@/components/site/store-badges";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { organizationJsonLd } from "@/lib/site/structured-data";
import "../pro-landing/landing.css";
import { SHOTS } from "../decors/page/shots";
import { Headline } from "../pro-landing/headline";
import { FounderWord } from "../site-decors/founder/founder-word";
import { AppScene } from "./app-scene";
import appTall from "./assets/app-ville-haut.webp";
import appWide from "./assets/app-ville-large.webp";
import sea from "./assets/matiere-mer.avif";
import night from "./assets/matiere-nuit.avif";
import roofs from "./assets/matiere-toits.avif";
import landingTall from "./assets/palier-haut.webp";
import landingWide from "./assets/palier-large.webp";
import { BuildingStage } from "./building/building-stage";
import { Closing } from "./closing";
import { Guarantees } from "./guarantees";
import "./home.css";
import { HomeFilm } from "./home-film";
import { ProInvite } from "./pro-invite";
import { Proofs } from "./proofs";
import type { Commune } from "./relief/places";
import { Relief } from "./relief/relief";
import { TownStory } from "./story";

const t = fr.home;
const CONTROLS = fr.pages.guarantees.checks.map((check) => check.title);

export type HomeData = {
  trades: readonly { code: string; label: string }[];
  communes: readonly Commune[];
  /** Formule d'entrée, lue dans la table des formules (ADR 0264). */
  price: { cents: number; plan: string } | null;
  faq: readonly FaqItem[];
};

/** Titre d'une grande scène, au-dessus d'elle. */
function Intro({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[80rem] px-5 sm:px-10 3xl:max-w-[100rem]">{children}</div>;
}

/**
 * Accueil (F-01, refait en F-348, ADR 0525) : du ciel de Nice jusqu'à la porte d'entrée. La recherche
 * et les étapes devant la ville en 3D, puis les preuves, le film (F-372), les métiers dans l'immeuble,
 * le mot du fondateur, les garanties, l'application, la zone couverte, les questions et l'encart des
 * artisans.
 * Aucun chiffre ni témoignage inventé.
 */
export function HomeLanding({ trades, communes, price, faq }: HomeData) {
  return (
    <main className="-mt-[4.75rem] bg-background sm:-mt-24">
      {/* Identité de MENAO pour Google et les assistants IA (ADR 0134). */}
      <JsonLd data={organizationJsonLd()} />
      <TownStory />

      {/* La suite monte par-dessus la dernière image du décor. */}
      <div className="relative z-10 -mt-[100svh] rounded-t-[2rem] bg-background sm:rounded-t-[3rem]">
        <Proofs matters={[roofs, sea, night]} />

        <div className="mx-auto max-w-[88rem] px-3 pt-16 sm:px-6 lg:pt-28 3xl:max-w-[108rem]">
          <HomeFilm />
        </div>

        <section id="metiers" aria-labelledby="home-trades" className="scroll-mt-20 pt-24 lg:pt-40">
          <Intro>
            <Headline id="home-trades" title={t.tradesTitle} subtitle={t.tradesSubtitle} />
          </Intro>
          <div className="mt-9 lg:mt-14">
            <BuildingStage trades={trades} />
          </div>
        </section>

        <FounderWord audience="client" className="pt-24 lg:pt-40" />

        <Guarantees shot={{ wide: landingWide, tall: landingTall }} controls={CONTROLS} />

        <section aria-labelledby="home-app" className="px-2 pt-20 sm:px-3 lg:pt-36">
          <AppScene
            wide={{
              image: appWide,
              size: [1536, 1024],
              screen: [1006.8, 136.6, 1298.6, 135.4, 1007.2, 768.6],
              radius: 37,
            }}
            tall={{
              image: appTall,
              size: [1024, 1536],
              crop: [128, 0, 760, 1500],
              screen: [349.4, 506.4, 667.6, 506.4, 349.2, 1178.6],
              radius: 42,
            }}
            ground="16 34 74"
            badges={<StoreBadges />}
          />
        </section>

        <Relief communes={communes} />

        <section aria-labelledby="home-faq" className="py-24 lg:py-40">
          <div className="mx-auto grid max-w-[80rem] gap-9 px-5 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-20 3xl:max-w-[100rem]">
            <div className="flex flex-col items-start gap-6 lg:sticky lg:top-32 lg:self-start">
              <Headline id="home-faq" title={t.faqTitle} />
              <TextLink href="/faq">
                {t.faqMore}
                <ArrowRight aria-hidden="true" className="ml-1.5 inline size-4" />
              </TextLink>
            </div>
            <FaqList items={faq} />
          </div>
          <FaqJsonLd items={faq} />
        </section>

        <ProInvite shot={SHOTS.roofs} price={price} tone="light" />
        <div className="h-24 lg:h-40" />
        <Closing shot={SHOTS.cityNight} ground="10 18 52" />
      </div>
      <SiteAssistantBubble />
    </main>
  );
}
