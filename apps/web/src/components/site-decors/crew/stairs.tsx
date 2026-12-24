"use client";

import { useRef, type CSSProperties } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import { useStage } from "../../home-decors/use-stage";
import escalier from "./assets/escalier.avif";
import "./stairs.css";

/** Les quatre marches sur la photo, en % : bord gauche, hauteur du texte au-dessus de la plante. */
const STEPS = [
  { left: 6, bottom: 21.5 },
  { left: 28, bottom: 36.5 },
  { left: 50, bottom: 52 },
  { left: 72.5, bottom: 71 },
] as const;

/**
 * Plus on monte, plus le citronnier donne (F-183) : quatre marches en pierre, une par étape. Sur
 * grand écran, l'escalier entier ; sur téléphone, on le monte en faisant défiler la page.
 */
export function GainStairs({
  id,
  eyebrow,
  title,
  lead,
  steps,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead: string;
  steps: readonly { readonly title: string; readonly text: string }[];
}) {
  const block = useRef<HTMLElement>(null);
  useStage(block, (climb) => block.current?.style.setProperty("--climb", climb.toFixed(4)));
  return (
    <section
      ref={block}
      aria-labelledby={id}
      data-head="wall"
      data-edge-top="#faaf91"
      className="gs-block"
    >
      <div className="gs-stage">
        <div className="gs-track">
          {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
          <img
            src={escalier.src}
            alt=""
            width={2880}
            height={1920}
            loading="lazy"
            decoding="async"
            className="gs-photo"
          />
          <div className="gs-words">
            <p className="sd-eyebrow">{frenchSpacing(eyebrow)}</p>
            <h2 id={id} className="gs-title">
              {frenchSpacing(title)}
            </h2>
            <p className="sd-lead">{frenchSpacing(lead)}</p>
          </div>
          <ol className="gs-steps">
            {steps.map((step, i) => (
              <li
                key={step.title}
                className="gs-step"
                style={
                  {
                    "--left": `${STEPS[i]?.left ?? 0}%`,
                    "--bottom": `${STEPS[i]?.bottom ?? 0}%`,
                    "--at": i / steps.length - 0.12,
                    "--d": 160 * i,
                  } as CSSProperties
                }
              >
                <h3>{frenchSpacing(step.title)}</h3>
                <p>{frenchSpacing(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
