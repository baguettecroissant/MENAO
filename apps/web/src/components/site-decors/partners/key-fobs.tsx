import type { CSSProperties } from "react";
import { InView } from "@/components/pro-landing/in-view";
import { frenchSpacing } from "@/lib/site/typography";
import ombre from "./assets/porte-cle-ombre.webp";
import porteCle from "./assets/porte-cle.avif";
import "./key-fobs.css";

/** Un porte-clés par public, accroché au mur : ils se balancent en arrivant à l'écran (F-59). */
export function KeyFobs({ items }: { items: readonly string[] }) {
  return (
    <InView amount={0.25}>
      <ul
        className="kf-list"
        style={
          {
            "--fob": `url(${porteCle.src})`,
            "--cast": `url(${ombre.src})`,
          } as CSSProperties
        }
      >
        {items.map((item, i) => (
          <li key={item} data-solid="" className="kf-item" style={{ "--i": i } as CSSProperties}>
            <span className="kf-swing">
              <span className="kf-fob" />
              <span className="kf-text">{frenchSpacing(item)}</span>
            </span>
            <span aria-hidden="true" className="kf-hook" />
          </li>
        ))}
      </ul>
    </InView>
  );
}
