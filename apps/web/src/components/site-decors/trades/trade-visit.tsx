"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { useStage } from "../../home-decors/use-stage";
import "../../home-decors/home.css";
import "../../pro-landing/landing.css";
import { camera, DOOR } from "./camera";
import { Leaves } from "./house";
import { HOUSES } from "./houses";
import { TRADE_SHOTS } from "./shots";
import "../enamel.css";
import "../site-decors.css";
import "./trade-visit.css";

const WIDE = "(min-width: 64rem) and (min-aspect-ratio: 1/1)";
/** Image vide : la photo n'est demandée que sur les écrans qui l'affichent. */
const NONE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/** Murs chargés ou sombres : le soleil les éclaircit derrière le texte. */
const LIGHT: Record<string, string> = {
  macon: "250 238 214 / 0.74",
  carreleur: "250 247 240 / 0.88",
  etancheur: "203 219 235 / 0.62",
  paysagiste: "252 226 194 / 0.72",
};

/**
 * Haut des pages d'un métier (F-02) : sa maison dans la rue, le titre sur la façade. La
 * porte s'ouvre à l'arrivée ; au défilement on la passe, et l'on se retrouve sur le chantier, à côté
 * de l'artisan. `inside` s'écrit alors sur le mur (sur téléphone, il suit sur la feuille). Sans lui,
 * on reste dans la rue. Sans défilement animé : la porte est ouverte, et la page suit.
 */
export function TradeVisit({
  code,
  label,
  children,
  inside,
}: {
  code: string;
  /** Nom du métier, sur la plaque. */
  label: string;
  children: ReactNode;
  inside?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const house = HOUSES[code]!;
  const shots = TRADE_SHOTS[code]!;

  useStage(block, (p, _way, top) => {
    const box = root.current;
    const stage = block.current?.firstElementChild as HTMLElement | null;
    if (!box || !stage || !inside) return;
    const wide = matchMedia(WIDE).matches;
    const { clientWidth, clientHeight } = stage;
    const side = wide ? 0 : 1;
    const [at, head] = [shots.at[side], shots.head[side]];
    const over = Math.max(0, -top);
    const view = camera(p, clientWidth, clientHeight, wide, at, shots.pan, over, head);
    const [scene, street] = [...stage.children] as [HTMLElement, HTMLElement];
    scene.style.transform = view.scene;
    street.style.transform = view.street;
    // Transparente, jamais cachée : cachée, Chrome la redessinerait en remontant à sa taille d'alors,
    // la porte grossie sept fois, et la mémoire de la carte graphique n'y suffit pas.
    street.style.opacity = view.fade.toFixed(3);
    box.style.setProperty("--out", view.out.toFixed(3));
    box.style.setProperty("--in", view.in.toFixed(3));
    box.toggleAttribute("data-inside", view.in > 0);
    box.toggleAttribute("data-outside", view.out > 0);
  });

  return (
    <div
      ref={root}
      className="tv-root"
      data-head="ink"
      data-still={inside ? undefined : ""}
      data-light={LIGHT[code] ? "" : undefined}
      data-outside=""
      style={
        {
          "--top": house.top,
          "--veil": house.veil,
          "--light": LIGHT[code],
          "--at-wide": shots.at[0],
          "--at-tall": shots.at[1],
          "--head-wide": shots.head[0],
          "--head-tall": shots.head[1],
          "--free": shots.free,
          "--pan": shots.pan,
          "--door-w": DOOR.width,
          "--door-h": DOOR.height,
        } as CSSProperties
      }
    >
      <picture>
        <source media={WIDE} srcSet={NONE} />
        <img src={shots.wall.tall.src} alt="" fetchPriority="high" className="tv-above" />
      </picture>
      <header className="tv-text" data-edge-top={house.top}>
        {children}
      </header>
      {inside && (
        <section aria-labelledby={`${code}-works`} className="tv-inside">
          {inside}
        </section>
      )}
      <div
        ref={block}
        aria-hidden="true"
        className="tv-block"
        data-edge-top={inside ? `${house.top} ${shots.edge} ${shots.edge}` : house.top}
      >
        <div className="tv-stage">
          {inside && (
            <picture className="tv-scene">
              <source media={WIDE} srcSet={shots.scene.wide.src} />
              <img src={shots.scene.tall.src} alt="" decoding="async" className="tv-photo" />
            </picture>
          )}
          <div className="tv-street">
            <picture>
              <source media={WIDE} srcSet={shots.wall.wide.src} />
              <img src={NONE} alt="" fetchPriority="high" className="tv-wall" />
            </picture>
            <div className="ds-house tv-house">
              <div className="ds-link">
                {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
                <img
                  src={house.front.src}
                  alt=""
                  fetchPriority="high"
                  className="ds-front tv-front"
                />
                <span className="ds-way">
                  {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
                  <img src={house.inside.src} alt="" loading="lazy" className="ds-inside" />
                  <Leaves src={house.front.src} />
                </span>
                <span className="enamel ds-plaque">{label}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
