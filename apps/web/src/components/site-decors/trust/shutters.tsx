import type { CSSProperties } from "react";
import { Near } from "../../pro-landing/near";
import ferme from "../assets/volets.avif";
import ouvert from "../assets/volets-ouverts.avif";
import "./shutters.css";

/** Une fenêtre de Nice dont les volets se ferment au défilement (F-03), en CSS seul. */
export function Shutters() {
  return (
    <div aria-hidden="true" className="sh-frame">
      <Near className="sh-window" style={{ "--closed": `url(${ferme.src})` } as CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
        <img src={ouvert.src} alt="" loading="lazy" decoding="async" className="sh-photo" />
        <span className="sh-leaf" data-side="left" />
        <span className="sh-leaf" data-side="right" />
      </Near>
    </div>
  );
}
