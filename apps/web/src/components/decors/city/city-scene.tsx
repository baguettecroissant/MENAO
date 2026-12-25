"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { EdgeFades, FirstBands, followEdges, type Edges } from "../../pro-landing/edges";
import { delay } from "../../pro-landing/stills";
import { followBeats } from "../beats";
import "../beats.css";
import { hasGraphics } from "../graphics";
import { FADE, liveDecor } from "../life";
import { stackStills } from "../still-stack";
import type { CardSpec } from "./cards";
import { openKit } from "./kit";
import { screenHeight, type Player, type PlayerOptions } from "./player-tools";
import { isTall, POSTER_MEDIA, shapeShown, type Posters, type Still } from "./posters";

/** Un décor animé, son image d'attente et ses images fixes. */
export type SceneDecor = {
  posters: Posters;
  stills: readonly Still[];
  /** Couleur du ciel, avant la première image. */
  color: string;
  edges: Edges;
  screens: string[];
  load: () => Promise<(options: PlayerOptions) => Player>;
};

/** Économie de données ou mouvements réduits : le récit garde ses images fixes. */
function prefersStills(): boolean {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  return (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    Boolean(connection?.saveData) ||
    typeof Worker === "undefined"
  );
}

/**
 * Récit devant la ville en 3D (F-348, ADR 0525). Le décor reste en place pendant que les textes
 * passent devant lui ; chaque enfant marqué `data-beat` est un temps fort. Image fixe dès le premier
 * affichage, puis décor 3D dès qu'il est prêt ; d'ici là, ou si l'appareil ne suit pas, ou si la
 * personne a demandé moins de mouvement, les images fixes suivent le récit (F-375, ADR 0545). Le
 * bloc qui suit doit porter `-mt-[100svh]` : il recouvre la nuit.
 */
export function CityScene({
  children,
  cards,
  decor: { posters, stills, color, edges, screens, load },
}: {
  children: ReactNode;
  cards: readonly CardSpec[];
  decor: SceneDecor;
}) {
  const root = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const scene = root.current;
    const target = host.current;
    const first = poster.current;
    if (!scene || !target || !first) return;
    const tale = followBeats(scene);
    const tint = followEdges(scene, edges);
    const pictures = stackStills(first, (k) => shapeShown(stills[k - 1]!));
    let floors: number[] = [];
    /** Place dans le récit, et si le décor se voit. */
    let at = 0;
    let shown = true;
    /** Le décor animé est à l'écran : les images fixes se taisent. */
    let playing = false;
    let timer = 0;

    const picture = () => pictures.look(Math.round(at));
    const follow = () => {
      const { p, out, ...place } = tale.follow();
      at = p;
      // Recouvert par la suite de la page, ou au-dessus de l'écran : plus rien à dessiner.
      shown = !out;
      tint.move(p, place);
      if (!playing && shown) void picture();
    };
    const measure = () => {
      tale.measure();
      // Bas des textes marqués, une fois en place dans l'écran.
      floors = tale.beats.map((beat) => {
        const text = beat.querySelector<HTMLElement>("[data-floor]");
        const frame = text?.closest("[data-frame]") ?? beat;
        return text ? text.getBoundingClientRect().bottom - frame.getBoundingClientRect().top : 0;
      });
      follow();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(scene);
    addEventListener("scroll", follow, { passive: true });

    /** Ses images se préparent à l'écart de la page : elles partent avant lui. */
    const open = () => {
      const { clientWidth: w, clientHeight: h } = target;
      const kit = openKit(isTall(w, h));
      const screen = kit.reader.read(screens[0]!, { height: screenHeight(w, h) });
      screen.catch(() => {});
      return { kit, screen };
    };
    let ahead: ReturnType<typeof open> | null = null;
    const forget = () => {
      ahead?.kit.reader.close();
      ahead = null;
    };
    const animated = !prefersStills() && hasGraphics();
    if (animated && scrollY < innerHeight) ahead = open();

    const life = animated
      ? liveDecor({
          target,
          async start(light, wanted) {
            const play = await load();
            if (!wanted()) return null;
            const images = ahead ?? open();
            ahead = null;
            return play({
              host: target,
              at: () => pictures.step() ?? Math.round(at),
              progress: () => (shown ? at : null),
              screens,
              ...images,
              light,
              cards,
              poster: () => shapeShown(posters),
              floors: () => floors,
              onReady() {
                playing = true;
                pictures.keep();
                setLive(true);
                // Une fois recouvertes, les images fixes rendent leur mémoire.
                timer = window.setTimeout(() => playing && pictures.clear(), 500);
              },
              async onFail(lost) {
                playing = false;
                life?.fell(lost);
                const ready = picture();
                // Trop lent : sa dernière image reste devant tant que l'image fixe n'est pas prête.
                if (!lost) await ready;
                setLive(false);
                if (!lost) await delay(FADE * 1000);
              },
            });
          },
          clear() {
            forget();
            playing = false;
            setLive(false);
            void picture();
          },
        })
      : null;

    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", follow);
      sizes.disconnect();
      life?.stop();
      forget();
      tint.stop();
    };
    // Décor et cartes : fixes pour toute la visite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={root}
      className="pl-ground relative text-white"
      style={{ "--scene": color, "--ground": edges.bottom[0] } as CSSProperties}
    >
      <div
        aria-hidden="true"
        className="sticky top-0 h-lvh w-full overflow-hidden [@media(scripting:none)]:relative"
        style={{ backgroundColor: color }}
      >
        <div data-stills="" className="absolute inset-0 isolate">
          <picture>
            <source media={POSTER_MEDIA.phone} srcSet={posters.phone.src} />
            <source media={POSTER_MEDIA.tablet} srcSet={posters.tablet.src} />
            <img
              ref={poster}
              src={posters.wide.src}
              alt=""
              fetchPriority="high"
              decoding="async"
              data-on=""
              className="still"
            />
          </picture>
        </div>
        <div
          ref={host}
          className={`absolute inset-0 transition-opacity duration-300 ${live ? "opacity-100" : "opacity-0"}`}
        />
        <EdgeFades edges={edges} />
      </div>
      <div className="relative -mt-[100lvh]">
        {children}
        {/* Place du bloc suivant, qui recouvre la nuit. */}
        <div aria-hidden="true" className="h-svh" />
      </div>
      <FirstBands edges={edges} />
    </div>
  );
}
