"use client";

import { useState, type CSSProperties } from "react";
import { SOFTWARE_PAGE } from "@/content/logiciel";
import { Phone } from "./phone";

/* eslint-disable @next/next/no-img-element -- images précompressées (spec §4.4) */

const t = SOFTWARE_PAGE.day;

/** La journée, tirée au mètre : quatre heures, quatre écrans. */
export function Day() {
  const [hour, setHour] = useState(0);
  const [touched, setTouched] = useState(false);
  const choose = (index: number) => {
    setTouched(true);
    setHour(index);
  };
  const current = t.hours[hour]!;
  return (
    <div className="cadre jour">
      <div className="jour-mots">
        <h2>{t.title}</h2>
        <div
          className={`metre ${touched ? "touche" : ""}`}
          data-p={hour}
          style={{ "--part": hour / (t.hours.length - 1) } as CSSProperties}
        >
          <div className="ombre">
            <div className="ruban" />
          </div>
          <svg className="fl fl-g" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 6 8.5 12l6 6" />
          </svg>
          <svg className="fl fl-d" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9.5 6 6 6-6 6" />
          </svg>
          <img className="boitier" src="/images/logiciel/metre.webp" alt="" />
          <input
            type="range"
            min="0"
            max={t.hours.length - 1}
            step="1"
            value={hour}
            aria-label={t.slider}
            aria-valuetext={current.label}
            onChange={(event) => choose(Number(event.target.value))}
          />
        </div>
        <div className="heures">
          {t.hours.map((h, i) => (
            <button key={h.label} type="button" aria-pressed={i === hour} onClick={() => choose(i)}>
              {h.label}
            </button>
          ))}
        </div>
        <div className="dit" aria-live="polite">
          {t.hours.map((h, i) => (
            <div key={h.label} className={i === hour ? "la" : undefined}>
              <h3>{h.title}</h3>
              <p>{h.text}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="jour-tel">
        <Phone clock={current.clock} className="fixe">
          {t.hours.map((h, i) => (
            <img
              key={h.screen}
              className={i === hour ? "la" : undefined}
              src={h.screen}
              alt={h.alt}
              aria-hidden={i !== hour}
              loading="lazy"
            />
          ))}
        </Phone>
      </div>
    </div>
  );
}
