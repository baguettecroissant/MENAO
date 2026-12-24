import type { CSSProperties } from "react";
import fente from "./assets/porte-fente.avif";
import panneau from "./assets/porte-panneau.avif";
import volet from "./assets/volet-porte.avif";
import { Slot } from "./letterbox";
import "./request-doors.css";

/**
 * Demande envoyée (F-11) : une porte par artisan contacté, à son nom, et la demande qui tombe dans
 * chaque fente à l'arrivée. Décor : les noms sont écrits dans la page.
 */
export function RequestDoors({ names, className = "" }: { names: string[]; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rd-row ${className}`}
      style={{ "--panel": `url(${panneau.src})`, "--strip": `url(${fente.src})` } as CSSProperties}
    >
      {names.map((name, index) => (
        <div key={name} className="rd-door" style={{ "--i": String(index) } as CSSProperties}>
          <div className="rd-panel">
            <span className="rd-plate" data-text={name} />
          </div>
          <div className="rd-strip">
            <Slot flap={volet} />
          </div>
        </div>
      ))}
    </div>
  );
}
