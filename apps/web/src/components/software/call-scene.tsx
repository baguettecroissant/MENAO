"use client";

import { useEffect, useRef, useState } from "react";
import { quadTransform, timedWords, type QuadCorners } from "@menao/core";
import { SOFTWARE_PAGE } from "@/content/logiciel";
import { AddOption } from "./add-option";

/* eslint-disable @next/next/no-img-element -- images précompressées (spec §4.4) */

const t = SOFTWARE_PAGE.call;
const TURNS = t.turns.map(({ from, words }) => ({ from, words: timedWords(words) }));
const WIDE = "(min-aspect-ratio: 1/1)";
/** Largeur de chaque photo et coins de l'écran du téléphone, en pixels de la photo. */
const SCREEN: Record<"wide" | "tall", { width: number; corners: QuadCorners }> = {
  wide: {
    width: 2036,
    corners: [
      [1525, 714],
      [1680, 695],
      [1884, 859],
      [1703, 902],
    ],
  },
  tall: {
    width: 1024,
    corners: [
      [489, 1260],
      [633, 1230],
      [856, 1402],
      [681, 1447],
    ],
  },
};
/** Taille de l'écran dessiné (`.sonne`), avant la perspective. */
const DRAWN = { width: 300, height: 620 };

const clock = (seconds: number) => `0:${String(Math.floor(seconds)).padStart(2, "0")}`;

/** Le téléphone posé sur le tréteau sonne ; on écoute Manon décrocher, et l'appel s'écrit. */
export function CallScene() {
  const photo = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const sound = useRef<HTMLAudioElement>(null);
  const [step, setStep] = useState<"idle" | "live" | "done" | "failed">("idle");
  const [at, setAt] = useState(0);
  const live = step === "live";

  useEffect(() => {
    const box = photo.current;
    const drawn = screen.current;
    if (!box || !drawn) return;
    const place = () => {
      const { width, corners } = SCREEN[window.matchMedia(WIDE).matches ? "wide" : "tall"];
      const scale = box.clientWidth / width;
      drawn.style.transform = quadTransform(
        DRAWN.width,
        DRAWN.height,
        corners.map(([x, y]) => [x * scale, y * scale] as const) as unknown as QuadCorners,
      );
      drawn.style.visibility = "visible";
    };
    const observer = new ResizeObserver(place);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!live) return;
    let frame = requestAnimationFrame(function follow() {
      // Au vingtième de seconde : assez pour les mots, sans redessiner à chaque image.
      setAt(Math.floor((sound.current?.currentTime ?? 0) * 20) / 20);
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [live]);

  const listen = () => {
    const audio = sound.current;
    if (!audio) return;
    if (live) {
      audio.pause();
      setStep("done");
      return;
    }
    audio.currentTime = 0;
    setAt(0);
    audio.play().then(
      () => setStep("live"),
      () => setStep("failed"),
    );
  };

  return (
    <section
      id="appel"
      className={`appel ${live ? "ligne" : ""} ${live || step === "done" ? "lu" : ""}`}
    >
      <div ref={photo} className="photo-a" aria-hidden="true">
        <picture>
          <source media={WIDE} srcSet="/images/logiciel/appel-large.webp" />
          <img src="/images/logiciel/appel-haut.webp" alt="" loading="lazy" />
        </picture>
        <div ref={screen} className="sonne">
          {live ? (
            <img src="/images/logiciel/manon.webp" alt="" />
          ) : (
            <u>
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" />
              </svg>
            </u>
          )}
          <b>{live ? t.phone.name : t.phone.number}</b>
          <span>{live ? t.phone.live(clock(at)) : t.phone.ringing}</span>
          <i />
        </div>
      </div>
      <div className="cadre">
        <div className="appel-mots">
          <p className="opt">{SOFTWARE_PAGE.option}</p>
          <h2>
            <span>{t.title[0]}</span> <span>{t.title[1]}</span>
          </h2>
          <p className="chapo">{t.text}</p>
          <button type="button" className="btn btn-n ecoute" onClick={listen}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={live ? "M7 6h3.6v12H7zM13.4 6H17v12h-3.6z" : "M8 5.5v13l10.5-6.5z"} />
            </svg>
            {{ idle: t.listen, live: t.stop, done: t.again, failed: t.failed }[step]}
          </button>
          <div className="dialogue">
            {(live || step === "done") &&
              TURNS.filter(({ words }) => at >= words[0]![1] - 0.1).map(({ from, words }) => (
                <p key={words[0]![1]} className={from === "client" ? "c" : undefined}>
                  {words.map(([word, second]) => (
                    <span key={second} className={at >= second - 0.05 ? "dit-m" : undefined}>
                      {word}{" "}
                    </span>
                  ))}
                </p>
              ))}
            {step === "done" && at > 18 && (
              <p className="pose">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
                {t.booked}
              </p>
            )}
          </div>
          <AddOption code="manon" />
        </div>
      </div>
      {/* Le texte de l'appel s'écrit à l'écran pendant l'écoute. */}
      <audio ref={sound} preload="none" src={t.sound} onEnded={() => setStep("done")} />
    </section>
  );
}
