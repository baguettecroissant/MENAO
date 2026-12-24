import type { CSSProperties } from "react";
import type { Shot } from "../decors/page/shot";

/** Photo d'une page en deux cadrages : couchée sur grand écran, debout ailleurs. */
export function ScenePicture({
  shot,
  className = "",
  photoClassName = "",
  priority = false,
  wideFrom = "(min-width: 64rem) and (min-aspect-ratio: 1/1)",
  style,
  "data-photo": photo,
}: {
  shot: Shot;
  className?: string;
  photoClassName?: string;
  /** Photo du haut de page : chargée tout de suite. */
  priority?: boolean;
  /** Écrans qui reçoivent la photo couchée. */
  wideFrom?: string;
  style?: CSSProperties;
  /** Rang de la photo dans une scène. */
  "data-photo"?: number;
}) {
  return (
    <picture className={className} style={style} data-photo={photo}>
      <source media={wideFrom} srcSet={shot.wide.src} />
      <img
        src={shot.tall.src}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        className={photoClassName}
      />
    </picture>
  );
}
