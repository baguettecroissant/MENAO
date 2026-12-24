import type { CSSProperties } from "react";
import buildingOff from "./assets/building-off.avif";
import buildingOn from "./assets/building-on.avif";
import villaOff from "./assets/villa-off.avif";
import villaOn from "./assets/villa-on.avif";
import "./home-facade.css";

/** Haut de chaque étage, du trottoir au toit, en % de la hauteur de l'image. */
const BUILDING_LEVELS = [97.88, 82.12, 67.45, 54.1, 40.76, 27.42, 15.14];
const VILLA_LEVELS = [81.35, 64.48, 50.33];

const HOMES = {
  appartement: {
    off: buildingOff.src,
    on: buildingOn.src,
    levels: BUILDING_LEVELS,
    bays: 5,
    x: 10.63,
  },
  maison: { off: villaOff.src, on: villaOn.src, levels: VILLA_LEVELS, bays: 4, x: 10.92 },
} as const;

/**
 * « Mon logement » (F-353, ADR 0535) : un immeuble niçois, ou une maison, à la tombée du jour. Les
 * volets de l'étage du client s'ouvrent et ses fenêtres s'allument une à une, à mesure que la fiche
 * se remplit. Décor seul : la barre et les rubriques disent la même chose à côté.
 */
export function HomeFacade({
  type,
  floor,
  done,
  total,
  className = "",
}: {
  /** « appartement » ou « maison » ; un immeuble tant que rien n'est dit. */
  type: string | null;
  /** Étage du client : 0 pour le rez-de-chaussée, au-delà du cinquième on reste sous le toit. */
  floor: number | null;
  done: number;
  total: number;
  className?: string;
}) {
  const home = HOMES[type === "maison" ? "maison" : "appartement"];
  const top = home.levels.length - 2;
  // Une maison s'allume à l'étage, puis partout quand la fiche est complète.
  // Sans étage connu, on est devant la porte.
  const level = type === "maison" ? top : Math.max(0, Math.min(floor ?? 0, top));
  const lit = done === 0 ? 0 : Math.max(1, Math.round((done / total) * home.bays));
  const rooms = Array.from({ length: lit }, (_, bay) => ({ bay, level }));
  if (type === "maison" && done === total)
    for (let bay = 0; bay < home.bays; bay++) rooms.push({ bay, level: 0 });
  const width = (100 - 2 * home.x) / home.bays;
  return (
    <div
      aria-hidden="true"
      className={`hf ${className}`}
      style={
        {
          "--off": `url(${home.off})`,
          "--on": `url(${home.on})`,
          "--at": String((home.levels[level]! + home.levels[level + 1]!) / 2),
        } as CSSProperties
      }
    >
      <div className="hf-in">
        {rooms.map((room, i) => {
          const bottom = home.levels[room.level]!;
          const ceiling = home.levels[room.level + 1]!;
          return (
            <span
              key={`${room.level}-${room.bay}`}
              className="hf-room"
              style={
                {
                  "--i": String(i),
                  "--x": String(home.x + room.bay * width),
                  "--y": String(ceiling),
                  "--w": String(width),
                  "--h": String(bottom - ceiling),
                } as CSSProperties
              }
            />
          );
        })}
      </div>
    </div>
  );
}
