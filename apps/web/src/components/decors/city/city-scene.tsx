"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { EdgeFades, FirstBands, followEdges, type Edges } from "../../pro-landing/edges";
import { delay, pictured } from "../../pro-landing/stills";
import { followBeats } from "../beats";
import "../beats.css";
import type { CardSpec } from "./cards";
import { POSTER_MEDIA, posterShown, type Posters } from "./posters";
import type { Player, PlayerOptions } from "./player-tools";

/** Un décor animé, son image d'attente et ses images fixes. */
export type SceneDecor = {
  posters: Posters;
  stills: readonly { wide: string; tall: string }[];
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
    typeof Worker === "undefined" ||
    typeof WebGL2RenderingContext === "undefined"
  );
}

/** Sans vraie carte graphique, inutile de télécharger la 3D. */
function hasGraphics(): boolean {
  const context = document
    .createElement("canvas")
    .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}

/**
 * Récit devant la ville en 3D (F-348, ADR 0525). Le décor reste en place pendant que les textes
 * défilent devant lui ; chaque enfant marqué `data-beat` est un temps fort. Image fixe dès le premier affichage, puis décor 3D chargé
 * quand la page est au repos ; images fixes seulement si l'appareil ne suit pas ou si la personne a
 * demandé moins de mouvement. Le bloc qui suit doit porter `-mt-[100svh]` : il recouvre la nuit.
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
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"poster" | "live" | "stills">("poster");
  const [still, setStill] = useState(0);

  useEffect(() => {
    const scene = root.current;
    const view = stage.current;
    const target = host.current;
    if (!scene || !view || !target) return;
    const tale = followBeats(scene);
    let floors: number[] = [];
    let progress: number | null = 0;
    let player: Player | null = null;
    let live = false;
    const tint = followEdges(scene, edges);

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
    const follow = () => {
      const { p, out, ...place } = tale.follow();
      // Recouvert par la suite de la page, ou au-dessus de l'écran : plus rien à dessiner.
      progress = out ? null : p;
      tint.move(p, place);
      if (!live) setStill(Math.round(p));
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(scene);
    addEventListener("scroll", follow, { passive: true });

    const visible = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) player?.resume();
      else player?.pause();
    });
    visible.observe(view);

    let cancelled = false;
    let idle = 0;
    const start = async () => {
      if (prefersStills() || !hasGraphics()) {
        setMode("stills");
        return follow();
      }
      const play = await load();
      if (cancelled) return;
      player = play({
        host: target,
        progress: () => progress,
        screens,
        cards,
        poster: () => posterShown(posters),
        floors: () => floors,
        onReady: () => {
          live = true;
          setMode("live");
        },
        onFail: async () => {
          live = false;
          player = null;
          follow();
          const image = stills[Math.round(progress ?? 0) - 1];
          if (image) await pictured(innerWidth <= innerHeight ? image.tall : image.wide);
          if (cancelled) return;
          setMode("stills");
          await delay(700);
        },
      });
    };
    // Après le chargement de la page, quand le navigateur est au repos.
    const wait = () => {
      const run = () => void start().catch(() => setMode("stills"));
      if (typeof requestIdleCallback === "function") {
        idle = requestIdleCallback(run, { timeout: 1500 });
      } else {
        idle = window.setTimeout(run, 200);
      }
    };
    if (document.readyState === "complete") wait();
    else addEventListener("load", wait, { once: true });

    return () => {
      cancelled = true;
      removeEventListener("load", wait);
      removeEventListener("scroll", follow);
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
      clearTimeout(idle);
      sizes.disconnect();
      visible.disconnect();
      player?.stop();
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
        ref={stage}
        aria-hidden="true"
        className="sticky top-0 h-lvh w-full overflow-hidden [@media(scripting:none)]:relative"
        style={{ backgroundColor: color }}
      >
        <picture>
          <source media={POSTER_MEDIA.phone} srcSet={posters.phone.src} />
          <source media={POSTER_MEDIA.tablet} srcSet={posters.tablet.src} />
          <img
            src={posters.wide.src}
            alt=""
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
          />
        </picture>
        {mode === "stills" &&
          stills.map((image, k) => (
            <picture key={image.wide}>
              <source media="(max-aspect-ratio: 1/1)" srcSet={image.tall} />
              <img
                src={image.wide}
                alt=""
                decoding="async"
                className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${still === k + 1 ? "opacity-100" : "opacity-0"}`}
              />
            </picture>
          ))}
        <div
          ref={host}
          className={`absolute inset-0 transition-opacity duration-700 ${mode === "live" ? "opacity-100" : "opacity-0"}`}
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
