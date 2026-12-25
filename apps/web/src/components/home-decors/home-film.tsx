"use client";

import { useEffect, useRef } from "react";
import { fr } from "@/i18n/fr";
import { Film, type FilmFile } from "../pro-landing/film";
import ball from "./assets/goutte-bille.webp";
import states from "./assets/goutte-etats.avif";
import ploc from "./assets/goutte-ploc.webp";
import "./home-film.css";

const t = fr.home.video;
const FILE = "/videos/menao-film-accueil-1";
const HOME_FILM: FilmFile = {
  src: "videos/menao-film-accueil-1.mp4",
  poster: { large: `${FILE}.webp`, small: `${FILE}-960.webp` },
  after: { large: `${FILE}-fin.webp`, small: `${FILE}-fin-960.webp` },
  captions: { src: `${FILE}.vtt`, label: t.captions },
  labels: t,
};

/** L'eau : 48 états de la goutte pendue au bec, sa chute, puis l'onde et les coups de crayon. */
function Drip() {
  return (
    <div className="hv-scene">
      <div className="hv-tap">
        {/* eslint-disable-next-line @next/next/no-img-element -- bande d'images déjà compressée */}
        <img src={states.src} alt="" width={3456} height={112} loading="lazy" decoding="async" />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- petite image déjà compressée */}
      <img className="hv-ball" src={ball.src} alt="" width={131} height={131} loading="lazy" />
      <span className="hv-ring" />
      <span className="hv-ring hv-ring-late" />
      {/* eslint-disable-next-line @next/next/no-img-element -- petite image déjà compressée */}
      <img className="hv-ploc" src={ploc.src} alt="" width={480} height={200} loading="lazy" />
    </div>
  );
}

/**
 * Film de l'accueil, « La goutte » (F-372, ADR 0543). Sa couverture est sa première image : l'ancien
 * robinet goutte sur le bouton de lecture. Le film vu, le robinet neuf la remplace, et plus rien ne
 * tombe. L'eau ne s'anime qu'à l'écran ; mouvement réduit : la goutte reste pendue.
 */
export function HomeFilm() {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = frame.current!;
    const watch = new IntersectionObserver(([entry]) =>
      element.toggleAttribute("data-live", !!entry?.isIntersecting),
    );
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={frame} className="hv">
      <Film film={HOME_FILM} living={<Drip />} knobPlace="pt-[22.5%]" />
    </div>
  );
}
