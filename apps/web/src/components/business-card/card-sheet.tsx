import type { ReactNode } from "react";
import { A4Page } from "@/components/a4-page";
import type { CardFaceName } from "./card-kit";

const COLUMNS = 2;
const ROWS = 5;
/** iPhone et iPad gardent plus de marge et un pied de page : une rangée de moins. */
const IOS_ROWS = 4;
const CARDS = Array.from({ length: COLUMNS * ROWS }, (_, i) => i);

/** Repères de coupe dans les marges, et un pointillé clair entre les rectos. En millimètres. */
function CutMarks({
  rows,
  dotted,
  className,
}: {
  rows: number;
  dotted: boolean;
  className: string;
}) {
  const bottom = rows * 55;
  const xs = Array.from({ length: COLUMNS + 1 }, (_, i) => i * 85);
  const ys = Array.from({ length: rows + 1 }, (_, i) => i * 55);
  const marks =
    xs.map((x) => `M${x} -3V-1M${x} ${bottom + 1}V${bottom + 3}`).join("") +
    ys.map((y) => `M-5.5 ${y}H-1.5M171.5 ${y}H175.5`).join("");
  const lines = xs.map((x) => `M${x} 0V${bottom}`).join("") + ys.map((y) => `M0 ${y}H170`).join("");
  return (
    <svg
      viewBox={`-5.5 -3 181 ${bottom + 6}`}
      className={`absolute top-0 left-[-5.5mm] w-[181mm] max-w-none ${className}`}
      fill="none"
      aria-hidden="true"
    >
      <path d={marks} stroke="#111728" strokeWidth={0.2} />
      {dotted && <path d={lines} stroke="#c9cfdb" strokeWidth={0.18} strokeDasharray="1 1.4" />}
    </svg>
  );
}

/** Consigne d'impression, avec le nombre de cartes de la feuille de cet appareil. */
export function SheetHint({ text }: { text: (cards: number) => string }) {
  return (
    <>
      <span className="ios:hidden">{text(COLUMNS * ROWS)}</span>
      <span className="hidden ios:inline">{text(COLUMNS * IOS_ROWS)}</span>
    </>
  );
}

/**
 * Planche A4 de 10 cartes (8 depuis un iPhone ou un iPad), vue à l'impression seulement : la page des
 * rectos, puis celle des versos, à imprimer en recto-verso (bord long), à 100 %. Les cartes sont
 * identiques : le verso tombe au dos de son recto.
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
      <A4Page margin={7} />
      {(["recto", "verso"] as const).map((face) => (
        <div
          key={face}
          className="relative mx-auto h-[281mm] w-[170mm] break-inside-avoid pt-[3mm] first-of-type:break-after-page ios:h-[226mm]"
        >
          <ul aria-label={`${label} : ${faces[face]}`} className="grid grid-cols-[85mm_85mm]">
            {CARDS.map((i) => (
              <li
                key={i}
                className={`h-[55mm] w-[85mm] overflow-hidden ${i < COLUMNS * IOS_ROWS ? "" : "ios:hidden"}`}
              >
                {face === "recto" ? recto : verso}
              </li>
            ))}
          </ul>
          <CutMarks rows={ROWS} dotted={face === "recto"} className="h-[281mm] ios:hidden" />
          <CutMarks
            rows={IOS_ROWS}
            dotted={face === "recto"}
            className="hidden h-[226mm] ios:block"
          />
        </div>
      ))}
    </div>
  );
}
