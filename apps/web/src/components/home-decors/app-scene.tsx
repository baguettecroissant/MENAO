"use client";

import type { StaticImageData } from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import ecranArtisans from "./assets/ecran-artisans.webp";
import ecranDevis from "./assets/ecran-devis.webp";
import ecranSuivi from "./assets/ecran-suivi.webp";
import "./app-scene.css";

const t = fr.appDownload;
/** Un écran par point fort, dans le même ordre. */
const SCREENS = [ecranArtisans, ecranDevis, ecranSuivi];
const [WIDTH, HEIGHT] = [804, 1748];
const TURN = 4200;
/** Photos déjà demandées, sur téléphone et sur grand écran. */
type Shown = { tall: boolean; wide: boolean };

/** Photo d'un téléphone à l'écran noir : taille, coins de l'écran (haut gauche, haut droit, bas gauche), rayon. */
export type PhoneShot = {
  image: StaticImageData;
  size: readonly [number, number];
  /** Partie montrée (x, y, largeur, hauteur), si ce n'est pas toute la photo. */
  crop?: readonly [number, number, number, number];
  screen: readonly [number, number, number, number, number, number];
  radius: number;
};

function Shot({
  shot,
  active,
  media,
  shown,
}: {
  shot: PhoneShot;
  active: number;
  media: keyof Shown;
  shown: boolean;
}) {
  const [w, h] = shot.size;
  const [x0, y0, x1, y1, x2, y2] = shot.screen;
  const place = [x1 - x0, y1 - y0]
    .map((d) => d / WIDTH)
    .concat(
      [x2 - x0, y2 - y0].map((d) => d / HEIGHT),
      [x0, y0],
    );
  const id = `ha-screen-${media}`;
  return (
    <svg
      viewBox={(shot.crop ?? [0, 0, w, h]).join(" ")}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="ha-shot"
      data-media={media}
    >
      {shown && <image href={shot.image.src} width={w} height={h} />}
      <defs>
        <clipPath id={id}>
          <rect
            width={WIDTH}
            height={HEIGHT}
            rx={(shot.radius * WIDTH) / Math.hypot(x1 - x0, y1 - y0)}
          />
        </clipPath>
      </defs>
      <g transform={`matrix(${place.map((n) => n.toFixed(5)).join(" ")})`} clipPath={`url(#${id})`}>
        {(shown ? SCREENS : []).map((screen, k) => (
          <image
            key={screen.src}
            href={screen.src}
            width={WIDTH}
            height={HEIGHT}
            preserveAspectRatio="none"
            className="ha-screen"
            data-on={active === k || undefined}
          />
        ))}
      </g>
    </svg>
  );
}

/**
 * L'application (F-01) : une main tient le téléphone dans la pièce terminée. Les trois points forts
 * se suivent tout seuls, l'écran avec eux ; on peut aussi en choisir un.
 */
export function AppScene({
  wide,
  tall,
  ground,
  badges,
}: {
  wide: PhoneShot;
  tall: PhoneShot;
  /** Fond sous les points forts, sur téléphone : trois composantes, « r g b ». */
  ground: string;
  badges: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const [shown, setShown] = useState<Shown>({ tall: false, wide: false });

  // Une seule des deux photos est montrée, selon la largeur : elle seule est chargée, à l'approche.
  useEffect(() => {
    const scene = root.current!;
    const pick = () => {
      const wide = scene.querySelector<SVGElement>('[data-media="wide"]')!;
      const media = getComputedStyle(wide).display === "none" ? "tall" : "wide";
      setShown((before) => (before[media] ? before : { ...before, [media]: true }));
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        pick();
        addEventListener("resize", pick);
      },
      { rootMargin: "150% 0px" },
    );
    watch.observe(scene);
    return () => {
      watch.disconnect();
      removeEventListener("resize", pick);
    };
  }, []);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watch = new IntersectionObserver(([entry]) => setAuto(Boolean(entry?.isIntersecting)), {
      threshold: 0.4,
    });
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setActive((k) => (k + 1) % SCREENS.length), TURN);
    return () => clearTimeout(timer);
  }, [auto, active]);

  return (
    <div
      ref={root}
      className="ha-scene"
      data-head="light"
      data-auto={auto || undefined}
      style={{ "--turn": `${TURN}ms`, "--ground": ground } as CSSProperties}
    >
      <Shot shot={tall} active={active} media="tall" shown={shown.tall} />
      <Shot shot={wide} active={active} media="wide" shown={shown.wide} />
      <div className="ha-text">
        <h2 id="home-app" className="hh-title">
          {frenchSpacing(t.title)}
        </h2>
        <div className="ha-more">
          <ul className="ha-features">
            {t.features.map((feature, k) => (
              <li key={feature}>
                <button
                  type="button"
                  aria-pressed={active === k}
                  onClick={() => setActive(k)}
                  className="ha-feature"
                >
                  {frenchSpacing(feature)}
                </button>
              </li>
            ))}
          </ul>
          {badges}
        </div>
      </div>
    </div>
  );
}
