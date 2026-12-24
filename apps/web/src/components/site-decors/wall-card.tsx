import type { CSSProperties, ReactNode } from "react";
import type { Shot } from "../decors/page/shot";
import { ScenePicture } from "./scene-picture";
import "./wall-card.css";

/**
 * Carte murale (F-348) : quelques mots sur un mur au soleil, à côté d'une photo prise contre ce mur.
 * Sur un écran étroit, la photo passe sous le texte et le mur continue au-dessus d'elle.
 */
export function WallCard({
  shot,
  wall,
  className = "",
  children,
}: {
  shot: Shot;
  /** Couleur du mur, « r g b ». */
  wall: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`wc-frame ${className}`}
      data-head="wall"
      style={{ "--wall": wall } as CSSProperties}
    >
      <ScenePicture
        shot={shot}
        className="wc-picture"
        photoClassName="wc-photo"
        wideFrom="(min-width: 40rem) and (min-aspect-ratio: 1/1)"
      />
      <div className="wc-text">{children}</div>
    </div>
  );
}
