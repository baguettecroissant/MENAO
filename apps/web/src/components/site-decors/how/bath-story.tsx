"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import ecranArtisans from "../../home-decors/assets/ecran-artisans.webp";
import ecranBesoin from "../../home-decors/assets/ecran-besoin.webp";
import ecranDevis from "../../home-decors/assets/ecran-devis.webp";
import { ease, span, useStage } from "../../home-decors/use-stage";
import { Floor } from "../../pro-landing/edges";
import "../../pro-landing/landing.css";
import { Breadcrumbs } from "../../site/breadcrumbs";
import avantHaut from "../assets/bain-avant-haut.avif";
import avantLarge from "../assets/bain-avant-large.avif";
import finiHaut from "../assets/bain-fini-haut.avif";
import finiLarge from "../assets/bain-fini-large.avif";
import planHaut from "../assets/bain-plan-haut.avif";
import planLarge from "../assets/bain-plan-large.avif";
import travauxHaut from "../assets/bain-travaux-haut.avif";
import travauxLarge from "../assets/bain-travaux-large.avif";
import visiteHaut from "../assets/bain-visite-haut.avif";
import visiteLarge from "../assets/bain-visite-large.avif";
import { ScenePicture } from "../scene-picture";
import "../site-decors.css";
import "./bath-story.css";
import { mosaic } from "./mosaic";

const t = fr.pages.howItWorks;

const FINI = { wide: finiLarge, tall: finiHaut };
const AVANT = { wide: avantLarge, tall: avantHaut };
/** La photo de chaque étape ; la deuxième se passe devant la même pièce. */
const PHOTOS = [
  AVANT,
  null,
  { wide: visiteLarge, tall: visiteHaut },
  { wide: planLarge, tall: planHaut },
  { wide: travauxLarge, tall: travauxHaut },
  FINI,
] as const;
/** Sol de chaque étape, sous la barre d'adresse de l'iPhone ; le plan, lui, est bleu. */
const FLOORS = [
  "#bda388",
  "#a59374",
  "#a59374",
  "#a59374",
  "#a59374",
  "#294bec",
  "#b5a18e",
  "#bda388",
] as const;
/** L'écran du téléphone à cette étape. */
const SCREENS = [ecranBesoin, ecranArtisans, null, ecranDevis, null, null] as const;

/** Moments où chaque texte est au repos, en écrans défilés : le titre, l'annonce, les six étapes. */
const REST = [0, 1.1, 2.05, 2.95, 3.85, 4.75, 5.65, 6.6] as const;
const TOTAL = 7.05;
/** Passage d'un texte au suivant. */
const TURN = REST.slice(1).map((at, i) => (at + REST[i]!) / 2);

const shown = (at: number, beat: number) =>
  (beat === 0 ? 1 : span(at, TURN[beat - 1]! + 0.02, TURN[beat - 1]! + 0.17)) *
  (beat === REST.length - 1 ? 1 : 1 - span(at, TURN[beat]! - 0.15, TURN[beat]!));

/** Où en est le mètre : rentré jusqu'à l'annonce, puis un cran par étape, avec un arrêt à chacune. */
function measured(at: number): number {
  for (let i = 1; i < REST.length - 1; i++) {
    const from = i === 1 ? -0.8 : i - 1;
    if (at < REST[i + 1]!)
      return from + (i - from) * ease(span(at, TURN[i]! - 0.24, TURN[i]! + 0.24));
  }
  return REST.length - 2;
}

/**
 * « Comment ça marche » (F-03) : une salle de bain de Nice, vue d'un seul point. Au défilement, elle
 * revient à ce qu'elle était, puis avance d'une étape à la fois : la demande, la visite, le plan, les
 * travaux, la réception. À gauche, un mètre se déroule d'un cran par étape. Sans animation, chaque
 * étape garde sa photo, dans le fil de la page.
 */
export function BathStory() {
  const block = useRef<HTMLDivElement>(null);
  const [beat, setBeat] = useState(0);

  // Les photos suivantes sont décodées d'avance : aucune n'apparaît en retard.
  useEffect(() => {
    const images = [...block.current!.querySelectorAll<HTMLImageElement>(".bs-photo img")];
    const decode = () => images.forEach((image) => image.decode().catch(() => {}));
    if (document.readyState === "complete") decode();
    else addEventListener("load", decode, { once: true });
    return () => removeEventListener("load", decode);
  }, []);

  useStage(block, (progress) => {
    const root = block.current!;
    const stage = root.firstElementChild as HTMLElement;
    // Le dernier écran du bloc passe sous la suite de la page.
    const at = progress * (TOTAL + 1);
    const size = [stage.clientWidth, stage.clientHeight] as const;
    const photo = (k: number) => stage.querySelector<HTMLElement>(`[data-photo="${k}"]`)!;
    const show = (element: HTMLElement, clip: string, seen: boolean) => {
      element.style.clipPath = clip;
      element.style.visibility = seen ? "visible" : "hidden";
    };

    const back = ease(span(at, 0.2, 0.95));
    const visit = ease(span(at, TURN[3]! - 0.08, TURN[3]! + 0.16));
    const plan = ease(span(at, TURN[4]! - 0.22, TURN[4]! + 0.2));
    const works = ease(span(at, TURN[5]! - 0.22, TURN[5]! + 0.24));
    const done = span(at, TURN[6]! - 0.24, TURN[6]! + 0.42);

    show(photo(1), `inset(0 0 0 ${((1 - back) * 100).toFixed(2)}%)`, back > 0 && plan < 1);
    const guest = photo(3);
    guest.style.opacity = visit.toFixed(3);
    guest.style.visibility = visit > 0 && plan < 1 ? "visible" : "hidden";
    show(photo(4), `inset(0 ${((1 - plan) * 100).toFixed(2)}% 0 0)`, plan > 0 && works < 1);
    show(photo(5), `inset(${((1 - works) * 100).toFixed(2)}% 0 0 0)`, works > 0 && done < 1);
    show(photo(6), mosaic(done, size, [0.74, 0.86]), done > 0);

    // Le trait de lumière au bord de ce qui change.
    const beam = stage.querySelector<HTMLElement>(".bs-beam")!;
    const [axis, place] =
      back > 0 && back < 1
        ? ["x", 1 - back]
        : plan > 0 && plan < 1
          ? ["x", plan]
          : works > 0 && works < 1
            ? ["y", 1 - works]
            : ["", 0];
    beam.dataset.axis = String(axis);
    beam.style.setProperty("--at", `${(Number(place) * 100).toFixed(2)}%`);

    stage.querySelectorAll<HTMLElement>("[data-beat]").forEach((text) => {
      const k = Number(text.dataset.beat);
      const seen = shown(at, k);
      const before = at < REST[k]!;
      text.style.opacity = seen.toFixed(3);
      text.style.visibility = seen > 0 ? "visible" : "hidden";
      text.style.transform = `translateY(${((1 - seen) * (before ? 28 : -28)).toFixed(1)}px)`;
    });
    stage.style.setProperty("--measured", measured(at).toFixed(3));
    const now = TURN.findIndex((turn) => at < turn);
    setBeat(now < 0 ? REST.length - 1 : now);
  });

  const screen = SCREENS[beat - 2] ?? null;
  const floor = FLOORS[beat] ?? FLOORS[0]!;

  return (
    <div
      ref={block}
      className="bs-block pl-ground"
      // Le plan se lit en blanc sur bleu, comme le menu qui passe devant.
      data-head={beat === 5 ? "light" : "ink"}
      data-edge-top={beat === 5 ? "#294cec" : "#dfcdb2"}
      data-edge-bottom={floor}
      style={{ "--way": TOTAL, "--ground": floor } as CSSProperties}
    >
      <div className="bs-stage">
        <section aria-labelledby="how-title" className="bs-hero">
          <ScenePicture shot={FINI} priority className="bs-photo" photoClassName="bs-image" />
          <div data-beat="0" className="bs-text bs-open">
            <Breadcrumbs items={[{ label: fr.site.home, href: "/" }, { label: t.title }]} />
            <h1 id="how-title" className="sd-title">
              {t.heroTitle} {t.heroAccent}
            </h1>
            <p className="sd-lead">{frenchSpacing(t.intro)}</p>
            <div className="sd-actions">
              <ButtonLink href="/recherche" size="lg">
                {t.cta}
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <a href="#artisans" className="sd-quiet">
                {t.ctaPro}
              </a>
            </div>
          </div>
        </section>

        <section aria-labelledby="how-client" className="bs-client">
          <div data-beat="1" className="bs-text bs-intro">
            <h2 id="how-client" className="hh-title">
              {frenchSpacing(t.clientTitle)}
            </h2>
            <p className="hh-lead">{frenchSpacing(t.clientSubtitle)}</p>
          </div>
          <ol className="bs-steps">
            {t.client.map((step, i) => {
              const shot = PHOTOS[i];
              return (
                <li key={step.title} className="bs-step" data-bare={shot ? undefined : ""}>
                  {shot && (
                    <ScenePicture
                      shot={shot}
                      className="bs-photo"
                      photoClassName="bs-image"
                      data-photo={i + 1}
                    />
                  )}
                  <div
                    data-beat={i + 2}
                    data-tone={i === 3 ? "light" : undefined}
                    className="bs-text"
                  >
                    <h3 className="bs-title">{frenchSpacing(step.title)}</h3>
                    <p className="bs-body">{frenchSpacing(step.text)}</p>
                    <p className="bs-tag">{step.tag}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <Floor color={floor} />
        <span aria-hidden="true" className="bs-beam" />
        <div aria-hidden="true" className="bs-tape">
          <div className="bs-ribbon">
            {t.client.map((step, i) => (
              <span key={step.title} style={{ "--k": i + 1 } as CSSProperties}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
        {/* Pour passer directement au parcours de l'artisan, à n'importe quelle étape. */}
        <nav aria-label={t.audienceLabel} className="bs-paths" data-on={beat > 1 ? "" : undefined}>
          <a href="#particuliers" aria-current="true">
            {t.clientTab}
          </a>
          <a href="#artisans">{t.proTab}</a>
        </nav>
        <div aria-hidden="true" className="bs-phone" data-on={screen ? "" : undefined}>
          {[ecranBesoin, ecranArtisans, ecranDevis].map((image) => (
            // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
            <img
              key={image.src}
              src={image.src}
              alt=""
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
              data-on={screen === image ? "" : undefined}
            />
          ))}
          <i />
        </div>
      </div>
      <span id="particuliers" className="bs-anchor" />
    </div>
  );
}
