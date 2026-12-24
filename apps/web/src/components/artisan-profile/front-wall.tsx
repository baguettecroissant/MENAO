import { isLogoImagePath } from "@menao/core";
import type { CSSProperties, ReactNode } from "react";
import { EnamelPlate } from "../objects/enamel-plate";
import { SunnyWall } from "../site-decors/wall/sunny-wall";
import oak from "./assets/cadre-chene.webp";
import walnut from "./assets/cadre-noyer.webp";
import { tradeWall } from "./walls";
import "./front-wall.css";

const frames = { "--oak": `url(${oak.src})`, "--walnut": `url(${walnut.src})` } as CSSProperties;

/** « 243 218 180 » en `#f3dab4` : la barre d'état de l'iPhone prend la couleur du mur. */
const hex = (wall: string) =>
  `#${wall
    .split(" ")
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")}`;

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

/**
 * Le mur devant chez l'artisan (F-358), à la couleur de son métier : ce qu'on y accroche, puis ce
 * qu'on y lit. La suite de la page glisse dessus.
 */
export function FrontWall({
  trade,
  className = "",
  children,
}: {
  trade: string | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const wall = tradeWall(trade);
  return (
    <div
      className={`front ${className}`}
      data-edge-top={hex(wall)}
      data-opening="ink"
      style={frames}
    >
      <SunnyWall color={wall}>{children}</SunnyWall>
    </div>
  );
}

/**
 * Ce qui est accroché au mur : son portrait dans un cadre de chêne et ses deux premiers chantiers
 * dans des cadres de noyer. Sans photo, une plaque émaillée à ses initiales. Décor : tout est repris
 * plus bas dans la page.
 */
export function HungPhotos({
  name,
  avatar,
  photos,
  className = "",
}: {
  name: string;
  avatar: string | null;
  photos: readonly string[];
  className?: string;
}) {
  return (
    <div aria-hidden="true" data-count={photos.length} className={`front-hung ${className}`}>
      {avatar ? (
        <span
          className="front-frame front-portrait"
          data-logo={isLogoImagePath(avatar) ? "" : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- image publique, sans optimisation payante (règle 13) */}
          <img src={avatar} alt="" decoding="async" />
        </span>
      ) : (
        <EnamelPlate text={initialsOf(name)} className="front-plate" />
      )}
      {photos.slice(0, 2).map((url) => (
        <span key={url} className="front-frame front-work">
          {/* eslint-disable-next-line @next/next/no-img-element -- image publique, sans optimisation payante (règle 13) */}
          <img src={url} alt="" decoding="async" />
        </span>
      ))}
    </div>
  );
}
