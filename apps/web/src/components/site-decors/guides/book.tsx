import type { CSSProperties } from "react";
import type { Guide } from "@/content/guides";
import { guideCover } from "@/lib/site/images";
import { frenchSpacing } from "@/lib/site/typography";
import { LogoMark } from "../../brand/logo";
import bain from "./assets/bain.avif";
import climaticien from "../trades/assets/metier-climaticien.avif";
import serrurier from "../trades/assets/metier-serrurier.avif";
import toile from "./assets/toile.webp";
import "./book.css";

/** Toiles de reliure, dans l'ordre des guides. */
const CLOTHS = ["navy", "ochre", "brick", "sage", "blue", "linen"] as const;

/** Guides sans photo de couverture : une image du même métier, purement décorative. */
const PLATES: Record<string, { src: string; position: string }> = {
  "prix-climatisation-reversible": { src: climaticien.src, position: "50% 22%" },
  "prix-renovation-salle-de-bain": { src: bain.src, position: "50% 60%" },
  "depannage-serrurier-tarifs-arnaques": { src: serrurier.src, position: "50% 24%" },
};

function plateOf(guide: Guide) {
  if (!guide.cover) return PLATES[guide.slug];
  const { src, srcSet } = guideCover(guide.slug);
  return { src, srcSet, position: guide.cover.position };
}

/**
 * Un guide en livre relié (ADR 0135) : toile, vignette collée, tranche de pages. Il s'entrouvre
 * quand on passe dessus. `heading` : le titre de la couverture, en titre de section dans une liste.
 */
export function Book({
  guide,
  rank = 0,
  heading: Heading = "h3",
  priority = false,
}: {
  guide: Guide;
  /** Place dans la rangée : elle choisit la toile. */
  rank?: number;
  heading?: "h3" | "span";
  priority?: boolean;
}) {
  const plate = plateOf(guide);
  return (
    <span
      className="bk-book"
      data-solid=""
      data-cloth={CLOTHS[rank % CLOTHS.length]}
      style={{ "--toile": `url(${toile.src})` } as CSSProperties}
    >
      <span className="bk-body">
        <span aria-hidden="true" className="bk-back" />
        <span aria-hidden="true" className="bk-edge" />
        <span aria-hidden="true" className="bk-leaf">
          <span className="bk-lines" />
        </span>
        <span className="bk-cover">
          {plate && (
            <span className="bk-plate">
              {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
              <img
                src={plate.src}
                srcSet={"srcSet" in plate ? plate.srcSet : undefined}
                sizes="(min-width: 64rem) 20vw, 42vw"
                alt=""
                loading={priority ? "eager" : "lazy"}
                decoding="async"
                style={{ objectPosition: plate.position }}
              />
            </span>
          )}
          <Heading className="bk-title">{frenchSpacing(guide.title)}</Heading>
          <LogoMark tone="white" className="bk-mark" />
        </span>
      </span>
    </span>
  );
}
