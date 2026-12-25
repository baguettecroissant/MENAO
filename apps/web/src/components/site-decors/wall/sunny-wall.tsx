import type { CSSProperties, ReactNode } from "react";
import enduit from "./assets/enduit.webp";
import olivier from "./assets/ombre-olivier.webp";
import "./sunny-wall.css";

/**
 * Un mur enduit, au soleil de Nice (F-03) : l'ombre d'un olivier y bouge à peine. Le fond des pages
 * sobres, et des objets qu'on accroche. `color` : trois composantes, « r g b ».
 */
export function SunnyWall({
  color = "243 218 180",
  shade = "right",
  className = "",
  children,
}: {
  color?: string;
  /** Côté d'où vient la branche. */
  shade?: "right" | "left";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`sw-wall ${className}`}
      data-shade={shade}
      data-head="wall"
      style={{ "--wall": color, "--plaster": `url(${enduit.src})` } as CSSProperties}
    >
      <span aria-hidden="true" className="sw-shade">
        {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
        <img src={olivier.src} alt="" width={1536} height={1024} loading="lazy" decoding="async" />
      </span>
      {children}
    </div>
  );
}
