import type { StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import { InView } from "../in-view";
import base from "./assets/base.avif";
import baseShut from "./assets/base-ferme.avif";
import baseHalf from "./assets/base-mi.avif";
import premium from "./assets/premium.avif";
import premiumShut from "./assets/premium-ferme.avif";
import ultimate from "./assets/ultimate.avif";
import ultimateDoor from "./assets/ultimate-porte.avif";
import ultimateRear from "./assets/ultimate-ferme.avif";
import "./kit-photo.css";

/** Ce que l'artisan emporte avec chaque formule : la caisse, la servante, le fourgon équipé. */
export const KITS = ["base", "premium", "ultimate"] as const;
export type Kit = (typeof KITS)[number];

const OPEN: Record<Kit, StaticImageData> = { base, premium, ultimate };

/** Pièces posées sur la photo ouverte, en pourcentage du cadre (mesurées dans les photos). */
type Piece = {
  name: string;
  image: StaticImageData;
  box: readonly [number, number, number, number];
};
const PIECES: Record<Kit, readonly Piece[]> = {
  base: [
    { name: "shut", image: baseShut, box: [21.484, 32.859, 65.104, 62.157] },
    { name: "half", image: baseHalf, box: [21.484, 32.859, 65.104, 62.157] },
  ],
  premium: [{ name: "shut", image: premiumShut, box: [28.646, 21.77, 43.229, 57.579] }],
  ultimate: [
    { name: "shut", image: ultimateRear, box: [1.953, 30.824, 29.102, 55.951] },
    { name: "door", image: ultimateDoor, box: [31.055, 33.672, 31.315, 49.949] },
  ],
};
/** Tiroirs de la servante : haut et bas de leur fente, recul quand ils sont fermés. */
const DRAWERS = [
  { top: 22.584, bottom: 65.209, back: 7.223 },
  { top: 41.607, bottom: 43.642, back: 8.952 },
  { top: 62.869, bottom: 21.465, back: 10.275 },
];

/**
 * L'objet d'une formule (F-348) : fermé, il s'ouvre quand il arrive à l'écran, le couvercle en trois
 * poses, les tiroirs l'un après l'autre, la porte du fourgon en coulissant. La photo ouverte est
 * toujours dessous : sans JavaScript ou sans mouvement, c'est elle qu'on voit.
 */
export function KitPhoto({ kit, wait = 0 }: { kit: Kit; wait?: number }) {
  return (
    <InView
      aria-hidden="true"
      amount={0.6}
      className="kp-frame"
      data-kit={kit}
      style={{ "--wait": `${wait}ms` } as CSSProperties}
    >
      <Photo image={OPEN[kit]} />
      {PIECES[kit].map(({ name, image, box: [left, top, width, height] }) => (
        <span
          key={name}
          className="kp-piece"
          data-piece={name}
          style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
        >
          <Photo image={image} />
        </span>
      ))}
      {kit === "premium" &&
        DRAWERS.map(({ top, bottom, back }, i) => (
          <span
            key={top}
            className="kp-drawer"
            style={
              {
                clipPath: `inset(${top}% 0 ${bottom}% 0)`,
                "--back": `-${back}%`,
                "--i": i,
              } as CSSProperties
            }
          >
            <Photo image={premium} />
          </span>
        ))}
    </InView>
  );
}

function Photo({ image }: { image: StaticImageData }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
    <img src={image.src} alt="" loading="lazy" decoding="async" draggable={false} />
  );
}
