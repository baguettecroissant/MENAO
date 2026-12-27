import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import type { ToolGrab } from "./tool-demo";
import metre from "../../assistant/assets/metre.webp";
import lame from "../../assistant/assets/lame.webp";
import niveau from "./assets/niveau.webp";
import ruban from "./assets/ruban.webp";
import "./tool-slider.css";

/**
 * Curseur en forme d'outil (F-348) : le mètre MENAO qu'on tire, ou la bulle d'un niveau. Un vrai
 * champ `range` est posé dessus, transparent : clavier, doigt et lecteur d'écran comme d'habitude.
 * Deux flèches encadrent l'objet, et `demo` le fait bouger tout seul avec une main (F-440) : sans
 * elles, rien ne disait qu'il se règle.
 */
export function ToolSlider({
  id,
  tool,
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  trackRef,
  demo,
  grab,
}: {
  id: string;
  tool: "tape" | "level";
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Piste, où la démonstration écrit la position exacte (`--live`). */
  trackRef?: Ref<HTMLDivElement>;
  /** Vrai pendant que l'objet bouge tout seul : la main est dessus, rien n'est lu à voix haute. */
  demo?: boolean;
  grab?: ToolGrab;
}) {
  return (
    <div className="ts-slider">
      <label htmlFor={id} className="ts-label">
        {label}
        <output htmlFor={id} aria-live={demo ? "off" : undefined}>
          {display}
        </output>
      </label>
      <div
        ref={trackRef}
        className="ts-track"
        data-tool={tool}
        data-demo={demo || undefined}
        style={
          {
            "--share": String((value - min) / (max - min)),
            "--steps": String((max - min) / step),
          } as CSSProperties
        }
      >
        {tool === "tape" ? (
          <>
            <span aria-hidden="true" className="ts-course" />
            <span aria-hidden="true" className="ts-shadow">
              <span
                className="ts-ribbon"
                style={{ backgroundImage: `url(${lame.src}), url(${ruban.src})` }}
              />
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
            <img src={metre.src} alt="" width={264} height={264} className="ts-knob" />
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="ts-level"
              style={{ borderImageSource: `url(${niveau.src})` }}
            />
            <span aria-hidden="true" className="ts-marks" />
            <span aria-hidden="true" className="ts-knob ts-bubble" />
          </>
        )}
        <span aria-hidden="true" className="ts-grip">
          <ChevronLeft strokeWidth={3} />
          <ChevronRight strokeWidth={3} />
        </span>
        {demo && (
          <span aria-hidden="true" className="ts-hand">
            <svg viewBox="0 0 24 24">
              <path d="M7 15 5.24 13.24a2 2 0 0 0-2.83 2.82l3.6 3.6C7.5 21.14 9.2 22 12 22h2a8 8 0 0 0 8-8v-3a2 2 0 0 0-4 0v-1a2 2 0 0 0-4 0V9a2 2 0 0 0-4 0V4a2 2 0 0 0-4 0v10" />
              <path d="M10 9v3M14 10v2M18 11v1.5" />
            </svg>
          </span>
        )}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={display}
          onChange={(event) => onChange(Number(event.target.value))}
          {...grab}
        />
      </div>
    </div>
  );
}
