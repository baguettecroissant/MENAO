"use client";

import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { ease, span, useStage } from "../../home-decors/use-stage";
import { Floor } from "../../pro-landing/edges";
import "../../pro-landing/landing.css";
import { Breadcrumbs } from "../../site/breadcrumbs";
import { sceneRelit } from "../../site/header-refresh";
import judas from "../assets/judas.avif";
import judasPres from "../assets/judas-pres.avif";
import palierHaut from "../assets/palier-haut.avif";
import palierLarge from "../assets/palier-large.avif";
import porteHaut from "../assets/porte-haut.avif";
import autourHaut from "../assets/palier-autour-haut.avif";
import autourLarge from "../assets/palier-autour-large.avif";
import porteLarge from "../assets/porte-large.avif";
import portePres from "../assets/porte-pres.avif";
import { ScenePicture } from "../scene-picture";
import "../site-decors.css";
import "./door-story.css";
import { type Door, type Step, type Under, under, walk } from "./peephole-path";
import type { Peephole } from "./peephole-player";

const t = fr.pages.guarantees;

const DOOR = { wide: porteLarge, tall: porteHaut };
const LANDING = { wide: palierLarge, tall: palierHaut };
const wideScreen = "(min-width: 64rem) and (min-aspect-ratio: 1/1)";

/**
 * Cadrages repris par `.gd-door` et `.gd-palier` : la photo et le dessin se remplacent sans bouger.
 * La taille des photos est écrite ici : la construction du site ne sait pas lire celle d'un AVIF.
 */
const WIDE: Door = {
  door: { src: porteLarge.src, size: [2560, 1707], at: [0.5, 0.4] },
  hole: [0.6686, 0.3193, 0.01953],
  leaf: [0.514, 0.035, 0.824, 0.908],
  landing: { src: palierLarge.src, size: [2560, 1707], at: [0.5, 0.2] },
  around: { src: autourLarge.src, place: [-0.10194, 0.36247, 0.80645, 0.53763] },
  face: [0.7464, 0.2558, 0.1733],
};
const TALL: Door = {
  door: { src: porteHaut.src, size: [1200, 2597], at: [0.5, 1], below: [0.5591, 424] },
  hole: [0.496, 0.7037, 0.02625],
  leaf: [0.289, 0.588, 0.705, 0.943],
  landing: {
    src: palierHaut.src,
    size: [1200, 2386],
    at: [0.5, 1],
    zoom: 1.1,
    below: [0.612, 424],
  },
  around: { src: autourHaut.src, place: [0.25241, -0.15564, 0.49797, 0.9901] },
  face: [0.4972, 0.6622, 0.0946],
};
const doorFor = () => (matchMedia(wideScreen).matches ? WIDE : TALL);
/** Les photos emboîtées du judas : demi-côtés des deux vues rapprochées, en rayons de l'anneau. */
const PHOTOS = { ring: judas.src, near: portePres.src, close: judasPres.src };
const REACH = [220 / 30, 75 / 30] as const;
/** Hauteur de la tête de l'artisan vue par la lentille, en parts du diamètre. */
const HEAD = 0.2;

/** Moments du récit, en écrans défilés. */
const INSIDE = [0.05, 1.5] as const;
const FIRST_CHECK = 2.75;
const CHECK = 0.4;
const VERDICT = FIRST_CHECK + CHECK * t.checks.length;
const TOTAL = VERDICT + 0.45;

/** Haut de l'écran, derrière l'heure de l'iPhone, et bas, sous la barre d'adresse. */
const TOP: Record<Under, string> = {
  wall: "#d9b78d",
  door: "#00355f",
  ring: "#8a6526",
  landing: "#dda252",
};
const FLOOR: Record<Under, string> = {
  wall: "#a46b4c",
  door: "#023560",
  ring: "#8a6526",
  landing: "#655851",
};

/** Visibilité des deux textes du palier : l'annonce, puis le dossier. */
const TEXTS = [
  (at: number) => span(at, 1.46, 1.68) * (1 - span(at, 2.3, 2.46)),
  (at: number) => span(at, 2.46, 2.66),
];

/**
 * Garanties (F-03) : on regarde par le judas. La porte s'approche, le titre accroché au mur part avec
 * elle, l'œil arrive à la lentille, et l'artisan est sur le palier : son dossier se coche ligne à
 * ligne. Sans carte graphique, la porte s'efface devant le palier ; sans animation, les deux photos
 * se suivent.
 */
export function DoorStory() {
  const block = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const way = useRef(0);
  const player = useRef<Peephole | null>(null);
  const [checked, setChecked] = useState(-1);

  /** Pose le titre sur le mur, et donne au menu et aux bords de l'écran la couleur du dessous. */
  const show = useCallback((step: Step, width: number, height: number) => {
    const [root, title] = [block.current, wall.current];
    if (!root || !title) return;
    const door = doorFor();
    const seen = 1 - span(step.zoom, 1.3, 2.4);
    title.style.transformOrigin = `${step.spot[0]}px ${step.spot[1]}px`;
    title.style.transform =
      step.zoom === 1
        ? ""
        : `translate(${step.x - step.spot[0]}px, ${step.y - step.spot[1]}px) scale(${step.zoom})`;
    // Sans le dessin, la photo de la porte s'approche elle-même.
    const photo = title.previousElementSibling as HTMLElement;
    photo.style.transformOrigin = title.style.transformOrigin;
    photo.style.transform = player.current ? "" : title.style.transform;
    title.style.opacity = seen.toFixed(3);
    title.style.visibility = seen > 0 ? "" : "hidden";
    const head = under(door, step, width * 0.14, 36);
    const top = under(door, step, width / 2, 2);
    const bottom = under(door, step, width / 2, height - 2);
    const tone = head === "wall" || head === "landing" ? "ink" : "light";
    if (root.dataset.head !== tone) {
      root.dataset.head = tone;
      sceneRelit();
    }
    if (root.dataset.edgeTop !== TOP[top]) root.dataset.edgeTop = TOP[top];
    if (root.dataset.edgeBottom === FLOOR[bottom]) return;
    root.dataset.edgeBottom = FLOOR[bottom];
    root.style.setProperty("--ground", FLOOR[bottom]);
    root.querySelector<HTMLElement>("[data-page-floor]")!.style.backgroundColor = FLOOR[bottom];
  }, []);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let live = true;
    const start = () =>
      void import("./peephole-player")
        .then(({ startPeephole }) => {
          if (!live) return;
          player.current = startPeephole({
            host: host.current!,
            photos: PHOTOS,
            reach: REACH,
            head: HEAD,
            doorFor,
            onStep: show,
            onFail: () => (player.current = null),
          });
          player.current.follow(way.current);
        })
        .catch(() => undefined);
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    return () => {
      live = false;
      removeEventListener("load", start);
      player.current?.stop();
      player.current = null;
    };
  }, [show]);

  useStage(block, (progress) => {
    const stage = block.current!.firstElementChild as HTMLElement;
    // Le dernier écran du bloc passe sous la suite de la page.
    const at = progress * (TOTAL + 1);
    const step = span(at, ...INSIDE);
    way.current = (step + ease(step)) / 2;
    if (player.current) player.current.follow(way.current);
    else {
      const [width, height] = [stage.clientWidth, stage.clientHeight];
      show(walk(doorFor(), width, height, way.current * 0.4), width, height);
    }
    stage.style.setProperty("--through", ease(span(way.current, 0.45, 0.8)).toFixed(3));
    stage.querySelectorAll<HTMLElement>("[data-beat]").forEach((text) => {
      const seen = TEXTS[Number(text.dataset.beat)]!(at);
      text.style.opacity = seen.toFixed(3);
      text.style.visibility = seen > 0 ? "visible" : "hidden";
    });
    setChecked(at < FIRST_CHECK ? -1 : Math.floor((at - FIRST_CHECK) / CHECK));
  });

  const all = checked >= t.checks.length;

  return (
    <div
      ref={block}
      className="gd-block pl-ground"
      data-head="ink"
      data-edge-top={TOP.wall}
      data-edge-bottom={FLOOR.wall}
      style={{ "--total": TOTAL, "--ground": FLOOR.wall } as CSSProperties}
    >
      <div className="gd-stage">
        <section aria-labelledby="guarantees-title" className="gd-hero">
          <ScenePicture shot={DOOR} priority className="gd-photo" photoClassName="gd-door" />
          <div ref={wall} className="gd-wall">
            <div className="gd-text">
              <Breadcrumbs items={[{ label: fr.site.home, href: "/" }, { label: t.title }]} />
              <h1 id="guarantees-title" className="sd-title">
                {t.heroTitle} {frenchSpacing(t.heroAccent)}
              </h1>
              <p className="sd-lead">{frenchSpacing(t.intro)}</p>
              <div className="sd-actions">
                <ButtonLink href="/recherche" size="lg">
                  {t.cta}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="guarantees-verified" className="gd-landing">
          <ScenePicture shot={LANDING} className="gd-photo" photoClassName="gd-palier" />
          <div data-beat="0" className="gd-text">
            <h2 id="guarantees-verified" className="hh-title">
              {frenchSpacing(t.checksTitle)}
            </h2>
            <p className="hh-lead">{frenchSpacing(t.checksSubtitle)}</p>
          </div>
          <div data-beat="1" className="gd-text gd-file">
            <p className="gd-file-title">
              {t.card.title}
              <span className="gd-verdict" data-on={all ? "" : undefined}>
                {t.card.status}
              </span>
            </p>
            <ul>
              {t.checks.map((check, i) => (
                <li
                  key={check.title}
                  className="gd-check"
                  data-done={i <= checked ? "" : undefined}
                  data-now={i === checked ? "" : undefined}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="11" />
                    <path d="M6.8 12.6l3.5 3.5 6.9-7.6" pathLength={1} />
                  </svg>
                  <h3>{frenchSpacing(check.title)}</h3>
                  <div className="gd-detail">
                    <p>{frenchSpacing(check.text)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="gd-expiry" data-on={all ? "" : undefined}>
              {frenchSpacing(t.expiry)}
            </p>
          </div>
        </section>

        <div ref={host} aria-hidden="true" className="gd-canvas" />
        <Floor color={FLOOR.wall} />
      </div>
      <span id="guarantees-checks" className="gd-anchor" />
    </div>
  );
}
