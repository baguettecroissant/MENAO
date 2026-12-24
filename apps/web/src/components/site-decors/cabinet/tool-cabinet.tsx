import type { CSSProperties } from "react";
import haut from "./assets/servante-haut.avif";
import large from "./assets/servante-large.avif";
import { ScenePicture } from "../scene-picture";
import "./tool-cabinet.css";

/** Haut de chaque tiroir puis milieu de son étiquette, en parts de la hauteur de chaque photo. */
const DRAWERS = [
  { wide: [10.94, 15.61], tall: [41.8, 44.66] },
  { wide: [18.83, 23.51], tall: [46.94, 49.64] },
  { wide: [26.83, 31.4], tall: [51.89, 54.52] },
  { wide: [34.39, 38.95], tall: [56.77, 59.41] },
  { wide: [42.28, 46.39], tall: [61.59, 64.16] },
  { wide: [49.83, 53.95], tall: [66.34, 69.01] },
  { wide: [56.93, 61.39], tall: [71.29, 73.96] },
  { wide: [64.94, 69.05], tall: [76.24, 78.91] },
  { wide: [72.38, 76.27], tall: [81.18, 83.85] },
  { wide: [79.59, 83.77], tall: [86.07, 88.7] },
  { wide: [86.92, 91.32], tall: [90.95, 93.65] },
] as const;
/** Au-delà, le nom d'un thème est écrit un peu plus petit pour tenir sur son étiquette. */
const LONG = 32;

/**
 * La servante d'atelier des questions des artisans (F-69) : un tiroir par thème, son nom sur
 * l'étiquette. Un tiroir s'avance sous la souris ou le doigt ; à l'arrivée, ils le font l'un après
 * l'autre.
 */
export function ToolCabinet({
  label,
  themes,
}: {
  label: string;
  themes: readonly { readonly id: string; readonly title: string }[];
}) {
  return (
    <div className="cb-frame">
      <div
        className="cb-picture"
        style={{ "--wide": `url(${large.src})`, "--tall": `url(${haut.src})` } as CSSProperties}
      >
        <ScenePicture shot={{ wide: large, tall: haut }} priority photoClassName="cb-photo" />
        <nav aria-label={label}>
          <ul>
            {themes.slice(0, DRAWERS.length).map((theme, i) => {
              const { wide, tall } = DRAWERS[i]!;
              return (
                <li key={theme.id}>
                  <a
                    href={`#${theme.id}`}
                    data-long={theme.title.length > LONG ? "" : undefined}
                    className="cb-drawer"
                    style={
                      {
                        "--i": i,
                        "--wide-y": wide[0],
                        "--wide-name": wide[1],
                        "--tall-y": tall[0],
                        "--tall-name": tall[1],
                      } as CSSProperties
                    }
                  >
                    <span className="cb-front">
                      <span className="cb-name">{theme.title}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
