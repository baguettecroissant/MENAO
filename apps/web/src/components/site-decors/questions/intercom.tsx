import type { CSSProperties } from "react";
import haut from "../assets/interphone-haut.avif";
import large from "../assets/interphone-large.avif";
import { ScenePicture } from "../scene-picture";
import "./intercom.css";

/**
 * L'interphone des questions fréquentes (F-03) : un bouton par thème, son nom sur l'étiquette. Les
 * étiquettes sont posées aux mesures de la photo ; elles s'éclairent l'une après l'autre à l'arrivée.
 */
export function Intercom({
  label,
  themes,
}: {
  label: string;
  themes: readonly { readonly id: string; readonly title: string }[];
}) {
  return (
    <div className="ic-frame">
      <div className="ic-picture">
        <ScenePicture
          shot={{ wide: large, tall: haut }}
          priority
          className="ic-photo"
          photoClassName="ic-photo"
        />
        <nav aria-label={label}>
          <ul>
            {themes.map((theme, i) => (
              <li key={theme.id}>
                <a href={`#${theme.id}`} className="ic-row" style={{ "--i": i } as CSSProperties}>
                  <span>{theme.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
