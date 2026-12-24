import type { CSSProperties } from "react";
import "../landing.css";
import "./pencil.css";

/** Coches faites à la main : trois gestes un peu différents. */
const TICKS = [
  "M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2",
  "M3.4 13.2c1.8 1 3.3 2.7 4.6 4.9 2.7-6.2 6.7-11.2 12.7-14.7",
  "M2.9 11.8c2.2 2 4 4.1 5.2 6.8C10.8 12.3 15 7.2 21.3 4",
];

/** Coche tracée au crayon quand elle arrive à l'écran (voir InView). `n` : son rang dans la liste. */
export function PencilTick({
  n = 0,
  className = "",
  delay = 0,
}: {
  n?: number;
  className?: string;
  delay?: number;
}) {
  return (
    <svg viewBox="0 0 24 22" fill="none" aria-hidden="true" className={className}>
      <path
        d={TICKS[n % TICKS.length]}
        pathLength={1}
        stroke="currentColor"
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pl-draw"
        style={{ "--d": String(delay), "--t": "0.35s" } as CSSProperties}
      />
    </svg>
  );
}

/** Trait de crayon sur un ancien prix, tiré de gauche à droite. */
export function PencilStrike({ delay = 0 }: { delay?: number }) {
  return (
    <svg
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className="pc-strike"
      style={{ "--d": String(delay) } as CSSProperties}
    >
      <path d="M2 13.5C24 9.5 55 7 98 5.5" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}

/** Un mot entouré d'un geste rapide ; à remonter (`key`) quand le mot change. */
export function PencilRing() {
  return (
    <svg
      viewBox="0 0 200 60"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className="pc-ring"
    >
      <path
        d="M31 11C73 1 153 1 184 15c25 13 9 32-34 39-45 6-111 5-137-8C-9 33 12 13 63 6"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
