"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Play } from "lucide-react";
import { fr } from "@/i18n/fr";
import { mediaUrl } from "@/lib/site/media";

export type FilmFile = {
  /** Chemin de la vidéo, sans barre au début ; image d'aperçu et sous-titres : adresses du site. */
  src: string;
  poster: string;
  captions?: { src: string; label: string };
  labels: { label: string; play: string; fallback: string };
};

const t = fr.pro.landing.video;
const PRO_FILM: FilmFile = {
  src: "videos/menao-film-pro-2.mp4",
  poster: "/videos/menao-film-pro.webp",
  captions: { src: "/videos/menao-film-pro-2.vtt", label: t.captions },
  labels: t,
};
const never = () => () => {};

/**
 * Film de l'Espace Pro (F-123, ADR 0275 et 0525) ou de l'accueil : fichier du site, chargé à la lecture
 * (`preload="none"`), avec une image d'aperçu et des sous-titres français. Grand bouton de lecture
 * avant le départ, puis les commandes du navigateur ; sans JavaScript, ces commandes dès le début.
 */
export function Film({ film = PRO_FILM }: { film?: FilmFile }) {
  const video = useRef<HTMLVideoElement>(null);
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [started, setStarted] = useState(false);
  const cover = ready && !started;

  return (
    <div className="pl-film group relative overflow-hidden rounded-[1.25rem] bg-[#0b1438] shadow-[0_50px_100px_-40px_rgb(11_20_56/0.65)] sm:rounded-[2rem]">
      <video
        ref={video}
        className="block aspect-video w-full"
        controls={!cover}
        playsInline
        preload="none"
        poster={film.poster}
        aria-label={film.labels.label}
        onPlay={() => setStarted(true)}
      >
        <source src={mediaUrl(film.src)} type="video/mp4" />
        {film.captions && (
          <track kind="captions" src={film.captions.src} srcLang="fr" label={film.captions.label} />
        )}
        {film.labels.fallback}
      </video>
      {cover && (
        <button
          type="button"
          onClick={() => void video.current?.play()}
          aria-label={film.labels.play}
          className="absolute inset-0 flex cursor-pointer items-center justify-center focus-visible:outline-none"
        >
          <span className="flex size-[4.5rem] items-center justify-center rounded-full bg-white text-[#1c46d6] shadow-[0_16px_50px_rgb(6_14_60/0.45)] transition-transform duration-300 group-hover:scale-110 group-has-focus-visible:ring-8 group-has-focus-visible:ring-white/40 sm:size-28">
            <Play aria-hidden="true" className="ml-1 size-8 fill-current sm:size-12" />
          </span>
        </button>
      )}
    </div>
  );
}
