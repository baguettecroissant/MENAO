"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LoaderCircle, Play } from "lucide-react";
import { fr } from "@/i18n/fr";
import { mediaUrl } from "@/lib/site/media";

/** Image d'aperçu en 1 920 et 960 pixels de large. */
type Still = { large: string; small: string };

export type FilmFile = {
  /** Chemin de la vidéo, sans barre au début ; image d'aperçu et sous-titres : adresses du site. */
  src: string;
  poster: Still;
  /** Image posée à la fin du film ; sans elle, la dernière image reste à l'écran. */
  after?: Still;
  captions?: { src: string; label: string };
  labels: { label: string; play: string; fallback: string };
};

const t = fr.pro.landing.video;
const PRO_FILM: FilmFile = {
  src: "videos/menao-film-pro-3.mp4",
  poster: { large: "/videos/menao-film-pro-3.webp", small: "/videos/menao-film-pro-3-960.webp" },
  captions: { src: "/videos/menao-film-pro-3.vtt", label: t.captions },
  labels: t,
};
const never = () => () => {};

function StillImage({ still }: { still: Still }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
    <img
      src={still.large}
      srcSet={`${still.small} 960w, ${still.large} 1920w`}
      sizes="(min-width: 90rem) 85rem, 94vw"
      alt=""
      width={1920}
      height={1080}
      loading="lazy"
      decoding="async"
      className="absolute inset-0 size-full object-cover"
    />
  );
}

/**
 * Film de l'Espace Pro (F-123, ADR 0275 et 0525) ou de l'accueil (F-372, ADR 0543) : fichier du site,
 * chargé à la lecture (`preload="none"`), avec une image d'aperçu et des sous-titres français. Grand
 * bouton de lecture avant le départ, puis les commandes du navigateur ; sans JavaScript, ces
 * commandes dès le début.
 *
 * L'image d'aperçu est une balise `<img>` et pas l'attribut `poster` : le navigateur attend qu'elle
 * approche de l'écran pour la demander. Elle reste devant jusqu'à la première image du film : pas de
 * cadre gris pendant le chargement.
 */
export function Film({
  film = PRO_FILM,
  living,
  knobPlace = "",
}: {
  film?: FilmFile;
  /** Décor animé posé sur l'image d'aperçu, jusqu'à la première image du film. */
  living?: ReactNode;
  /** Marge qui descend le bouton de lecture dans le cadre (au centre sans elle). */
  knobPlace?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  /** Lecture demandée, puis film à l'écran, puis film vu jusqu'au bout. */
  const [step, setStep] = useState<"idle" | "asked" | "running" | "seen">("idle");
  const waiting = ready && step !== "running";

  /** Film introuvable ou coupure : le bouton revient, et le clic suivant recharge le fichier. */
  function start() {
    const element = video.current!;
    if (element.networkState === element.NETWORK_NO_SOURCE) element.load();
    void element.play().catch(() => setStep("idle"));
  }

  return (
    <div className="pl-film group relative overflow-hidden rounded-[1.25rem] bg-[#0b1438] shadow-[0_50px_100px_-40px_rgb(11_20_56/0.65)] sm:rounded-[2rem]">
      {step !== "seen" && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 transition-[opacity,visibility] duration-200 ${ready ? "z-10" : ""} ${step === "running" ? "invisible opacity-0" : ""}`}
        >
          <StillImage still={film.poster} />
          {waiting && living}
        </div>
      )}
      {/* Demandée pendant la lecture : prête quand le film se termine. */}
      {film.after && (step === "running" || step === "seen") && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${step === "seen" ? "pl-after z-10" : ""}`}
        >
          <StillImage still={film.after} />
        </div>
      )}
      <video
        ref={video}
        className="relative block aspect-video w-full"
        controls={!waiting}
        playsInline
        preload="none"
        aria-label={film.labels.label}
        onPlay={() => setStep((now) => (now === "running" ? now : "asked"))}
        onPlaying={() => setStep("running")}
        onEnded={() => film.after && setStep("seen")}
      >
        <source src={mediaUrl(film.src)} type="video/mp4" onError={() => setStep("idle")} />
        {film.captions && (
          <track kind="captions" src={film.captions.src} srcLang="fr" label={film.captions.label} />
        )}
        {film.labels.fallback}
      </video>
      {waiting && (
        <button
          type="button"
          onClick={start}
          aria-label={film.labels.play}
          aria-busy={step === "asked"}
          className={`absolute inset-0 z-20 flex cursor-pointer items-center justify-center focus-visible:outline-none ${knobPlace}`}
        >
          <span className="pl-knob flex size-[4.5rem] items-center justify-center rounded-full bg-white text-[#1c46d6] shadow-[0_16px_50px_rgb(6_14_60/0.45)] transition-transform duration-300 group-hover:scale-110 group-has-focus-visible:ring-8 group-has-focus-visible:ring-white/40 sm:size-28">
            {step === "asked" ? (
              <LoaderCircle aria-hidden="true" className="size-8 animate-spin sm:size-12" />
            ) : (
              <Play aria-hidden="true" className="ml-1 size-8 fill-current sm:size-12" />
            )}
          </span>
        </button>
      )}
    </div>
  );
}
