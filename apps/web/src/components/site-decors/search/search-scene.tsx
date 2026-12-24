"use client";

import { needHelpLevel } from "@menao/core";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchBridge } from "@/components/project/search-bridge";
import { sceneRelit } from "@/components/site/header-refresh";
import murAvant from "./assets/mur-avant.avif";
import murFini from "./assets/mur-fini.avif";
import murTravaux from "./assets/mur-travaux.avif";
import pieceAvant from "./assets/piece-avant.avif";
import pieceFini from "./assets/piece-fini.avif";
import pieceTravaux from "./assets/piece-travaux.avif";
import tableAvant from "./assets/table-avant.avif";
import tableFini from "./assets/table-fini.avif";
import tableTravaux from "./assets/table-travaux.avif";
import { UnderstoodScreen } from "./understood-screen";
import "./search.css";

/** La même pièce, à rénover, en travaux puis terminée ; couleurs du mur derrière l'heure (iPhone). */
const ROOM = [
  { piece: pieceAvant, mur: murAvant, table: tableAvant, top: "#c8af99", bottom: "#ceb9a7" },
  { piece: pieceTravaux, mur: murTravaux, table: tableTravaux, top: "#b6957d", bottom: "#d9af8f" },
  { piece: pieceFini, mur: murFini, table: tableFini, top: "#2d3632", bottom: "#4f4f44" },
];
const WORKS = { vide: 0, insuffisant: 1, suffisant: 2 } as const;
/** Grand écran couché : une seule photo ; ailleurs, le mur en haut et la table plus bas. */
const WIDE = "(min-width: 64rem) and (min-aspect-ratio: 1/1)";
const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/**
 * Haut de la page de recherche (F-05) : on décrit ses travaux, et la pièce derrière le champ les
 * vit : à rénover, en chantier dès les premiers mots, terminée quand la description suffit. Sur la
 * table, le téléphone remplit la fiche avec ce que MENAO comprend.
 */
export function SearchScene({ title, children }: { title: ReactNode; children: ReactNode }) {
  const works = WORKS[needHelpLevel(useSearchBridge()?.draft ?? "")];
  // Les deux photos suivantes arrivent après la première, ou dès qu'on écrit.
  const [rested, setRested] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setRested(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(sceneRelit, [works]);
  const states = ROOM.slice(0, rested || works > 0 ? ROOM.length : 1);
  const head = works === 2 ? "light" : "ink";

  return (
    <section
      aria-labelledby="recherche"
      className="rh-scene"
      data-works={works}
      data-head={head}
      data-edge-top={ROOM[works]!.top}
    >
      <div className="rh-top">
        <div aria-hidden="true" className="rh-wall">
          {states.map(({ mur }, i) => (
            <picture key={mur.src} className="rh-layer" data-on={i <= works ? "" : undefined}>
              <source media={WIDE} srcSet={NOTHING} />
              <img src={mur.src} alt="" decoding="async" fetchPriority={i ? "low" : "high"} />
            </picture>
          ))}
        </div>
        {title}
      </div>
      <div className="rh-panel" data-head="page" data-edge-top="#f9f7f0">
        {children}
      </div>
      <div className="rh-room" data-head={head} data-edge-top={ROOM[works]!.bottom}>
        <div className="rh-desk">
          <div aria-hidden="true" className="rh-photo">
            {states.map(({ piece, table }, i) => (
              <picture key={piece.src} className="rh-layer" data-on={i <= works ? "" : undefined}>
                <source media="(min-width: 40rem)" srcSet={piece.src} />
                <img src={table.src} alt="" decoding="async" />
              </picture>
            ))}
          </div>
          <UnderstoodScreen />
        </div>
      </div>
    </section>
  );
}
