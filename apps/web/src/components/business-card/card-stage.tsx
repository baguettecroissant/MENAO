import type { ReactNode } from "react";
import shade from "./assets/table-ombre.webp";
import table from "./assets/table.webp";
import type { CardFaceName } from "./card-kit";
import { PaperCard } from "./card-view";

/** Recto et verso en grand, posés sur une table d'enduit clair au soleil. Jamais imprimé. */
export function CardStage({
  label,
  faces,
  recto,
  verso,
  turn,
  className = "",
}: {
  label: string;
  faces: Record<CardFaceName, string>;
  recto: ReactNode;
  verso: ReactNode;
  /** Change quand les cartes changent de modèle : elles se retournent. */
  turn?: string;
  className?: string;
}) {
  return (
    <section
      aria-label={label}
      className={`bcard-stage relative flex items-center justify-center rounded-card border border-border px-4 py-9 sm:py-12 3xl:py-16 print:hidden ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- décor précompressé (spec §4.4) */}
      <img src={table.src} alt="" className="bcard-table" />
      <div className="bcard-pair">
        {(["recto", "verso"] as const).map((face) => (
          <figure key={face} className="flex flex-col gap-2.5">
            <PaperCard turn={turn}>{face === "recto" ? recto : verso}</PaperCard>
            <figcaption className="text-xs font-medium text-[#6a6150]">{faces[face]}</figcaption>
          </figure>
        ))}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- décor précompressé (spec §4.4) */}
      <img src={shade.src} alt="" className="bcard-shade" />
    </section>
  );
}
