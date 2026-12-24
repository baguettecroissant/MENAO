import type { CSSProperties } from "react";
import metre from "../../assistant/assets/metre.webp";
import lame from "../../assistant/assets/lame.webp";
import niveau from "./assets/niveau.webp";
import ruban from "./assets/ruban.webp";
import "./tool-slider.css";

/**
 * Curseur en forme d'outil (F-348) : le mètre MENAO qu'on tire, ou la bulle d'un niveau. Un vrai
 * champ `range` est posé dessus, transparent : clavier, doigt et lecteur d'écran comme d'habitude.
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
}) {
  return (
    <div className="ts-slider">
      <label htmlFor={id} className="ts-label">
        {label}
        <output htmlFor={id}>{display}</output>
      </label>
      <div
        className="ts-track"
        data-tool={tool}
        style={
          {
            "--share": String((value - min) / (max - min)),
            "--steps": String((max - min) / step),
          } as CSSProperties
        }
      >
        {tool === "tape" ? (
          <>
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
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={display}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </div>
    </div>
  );
}
