import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../../decors/page/shot";
import { WallCard } from "../wall-card";
import haut from "./assets/bleu-haut.avif";
import large from "./assets/bleu-large.avif";
import "../enamel.css";
import "./founder-word.css";

const t = fr.site.founder;
/** Un bleu de travail accroché au mur : l'ancien métier du fondateur, sans portrait. */
const JACKET: Shot = { wide: large, tall: haut };

/**
 * Parole du fondateur (F-01) : ses phrases s'allument mot à mot pendant la lecture, sur le mur où son
 * bleu de travail est accroché. `audience` choisit ce qu'il dit : aux particuliers, aux artisans, ou en entier.
 */
export function FounderWord({
  audience,
  className = "",
}: {
  audience: "client" | "pro" | "about";
  className?: string;
}) {
  const lines = t[audience].map((line, i, all) =>
    frenchSpacing(`${i === 0 ? "« " : ""}${line}${i === all.length - 1 ? " »" : ""}`).split(" "),
  );
  const total = lines.reduce((n, words) => n + words.length, 0);
  let rank = 0;
  return (
    <section aria-labelledby="fondateur" className={`fw-section ${className}`}>
      <WallCard shot={JACKET} wall="242 207 166" className="fw-card">
        <h2 id="fondateur" className="enamel fw-plaque">
          {t.title}
        </h2>
        <figure className="contents">
          <blockquote className="fw-quote" style={{ "--n": total } as CSSProperties}>
            {lines.map((words, i) => (
              <p key={i}>
                {words.map((word, k) => (
                  <span key={k} className="fw-word" style={{ "--i": rank++ } as CSSProperties}>
                    {word}{" "}
                  </span>
                ))}
              </p>
            ))}
          </blockquote>
          <figcaption className="fw-name">
            <b>{t.name}</b>
            <span>{t.role}</span>
            <span>{t.past}</span>
          </figcaption>
        </figure>
      </WallCard>
    </section>
  );
}
