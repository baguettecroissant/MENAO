import type { ReactNode } from "react";
import type { CardFaceName } from "./card-kit";

const COLUMNS = 2;
const ROWS = 5;
const CARDS = Array.from({ length: COLUMNS * ROWS }, (_, i) => i);
/** Traits de coupe, en millimètres depuis le coin de la première carte. */
const VERTICAL = Array.from({ length: COLUMNS + 1 }, (_, i) => i * 85);
const HORIZONTAL = Array.from({ length: ROWS + 1 }, (_, i) => i * 55);
const MARKS =
  VERTICAL.map((x) => `M${x} -3V-1M${x} 276V278`).join("") +
  HORIZONTAL.map((y) => `M-8 ${y}H-1.5M171.5 ${y}H178`).join("");
const LINES =
  VERTICAL.map((x) => `M${x} 0V275`).join("") + HORIZONTAL.map((y) => `M0 ${y}H170`).join("");

/**
 * Planche A4 de 10 cartes, vue à l'impression seulement : la page des rectos, puis celle des versos,
 * à imprimer en recto-verso (bord long), à 100 %. Les cartes sont identiques : le verso tombe au dos
 * de son recto. Repères de coupe dans les marges, et un pointillé clair entre les rectos.
 */
export function CardSheet({
  label,
  faces,
  recto,
  verso,
}: {
  label: string;
  faces: Record<CardFaceName, string>;
  recto: ReactNode;
  verso: ReactNode;
}) {
  return (
    <div className="print-scale hidden print:block">
      <style>{"@page { size: A4; margin: 7mm; }"}</style>
      {(["recto", "verso"] as const).map((face) => (
        <div
          key={face}
          className="relative mx-auto h-[281mm] w-[170mm] break-inside-avoid pt-[3mm] first-of-type:break-after-page"
        >
          <ul aria-label={`${label} : ${faces[face]}`} className="grid grid-cols-[85mm_85mm]">
            {CARDS.map((i) => (
              <li key={i} className="h-[55mm] w-[85mm] overflow-hidden">
                {face === "recto" ? recto : verso}
              </li>
            ))}
          </ul>
          <svg
            viewBox="-8 -3 186 281"
            className="absolute top-0 left-[-8mm] h-[281mm] w-[186mm] max-w-none"
            fill="none"
            aria-hidden="true"
          >
            <path d={MARKS} stroke="#111728" strokeWidth={0.2} />
            {face === "recto" && (
              <path d={LINES} stroke="#c9cfdb" strokeWidth={0.18} strokeDasharray="1 1.4" />
            )}
          </svg>
        </div>
      ))}
    </div>
  );
}
