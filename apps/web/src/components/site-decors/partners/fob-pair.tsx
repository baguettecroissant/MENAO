import type { CSSProperties } from "react";
import { LogoMark } from "../../brand/logo";
import ombre from "./assets/porte-cle-ombre.webp";
import porteCle from "./assets/porte-cle.avif";
import "./key-fobs.css";

/** Le partenaire et MENAO, côte à côte : deux porte-clés accrochés au même mur (F-59). */
export function FobPair({ name }: { name: string }) {
  // Un nom long se compose plus petit : le mot le plus long tient dans la largeur du cuir.
  const longest = Math.max(...name.split(/[\s-]+/).map((word) => word.length));
  const scale = Math.min(1, 9.5 / longest, 26 / name.length);
  return (
    <div
      aria-hidden="true"
      className="kf-pair"
      style={{ "--fob": `url(${porteCle.src})`, "--cast": `url(${ombre.src})` } as CSSProperties}
    >
      {[name, null].map((text, i) => (
        <span
          key={text ?? "menao"}
          data-solid=""
          className="kf-item"
          style={{ "--i": i } as CSSProperties}
        >
          <span className="kf-swing">
            <span className="kf-fob" />
            <span className="kf-text" style={{ "--fit": scale } as CSSProperties}>
              {text ?? <LogoMark tone="white" className="kf-mark" />}
            </span>
          </span>
          <span className="kf-hook" />
        </span>
      ))}
    </div>
  );
}
