import type { CSSProperties } from "react";
import clef from "./assets/clef.avif";
import haut from "./assets/equipe-haut.avif";
import large from "./assets/equipe.avif";
import linteau from "./assets/linteau.avif";
import montant from "./assets/montant.avif";
import "./gate.css";

/** L'équipe MENAO, vue par le portail en pierre du mur : le linteau au-dessus, un montant à gauche. */
export function CrewGate({ alt }: { alt: string }) {
  return (
    <div
      className="cg-gate"
      style={{ "--stone": `url(${linteau.src})`, "--jamb": `url(${montant.src})` } as CSSProperties}
    >
      <picture className="cg-view">
        <source media="(min-width: 64rem) and (min-aspect-ratio: 1/1)" srcSet={large.src} />
        <img
          src={haut.src}
          alt={alt}
          width={1240}
          height={1274}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <span aria-hidden="true" className="cg-jamb" />
      <span aria-hidden="true" className="cg-lintel">
        {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
        <img src={clef.src} alt="" width={168} height={198} decoding="async" />
      </span>
    </div>
  );
}
