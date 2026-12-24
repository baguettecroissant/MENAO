"use client";

import type { ArtisanSignupDraft } from "@menao/core";
import type { StaticImageData } from "next/image";
import type { CSSProperties, ReactNode } from "react";
import bandeCle from "@/components/auth/assets/cle-bande.avif";
import cle from "@/components/auth/assets/cle.avif";
import medaillon from "@/components/auth/assets/medaillon.avif";
import bandeSacoche from "@/components/auth/assets/sacoche-bande.avif";
import sacoche from "@/components/auth/assets/sacoche.avif";
import { EdgeBands } from "@/components/auth/edge-bands";
import { Ceiling } from "@/components/pro-landing/edges";
import fente from "@/components/site-decors/contact/assets/porte-fente.avif";
import panneau from "@/components/site-decors/contact/assets/porte-panneau.avif";
import volet from "@/components/site-decors/contact/assets/volet-porte.avif";
import { Slot } from "@/components/site-decors/contact/letterbox";
import bandeArrivee from "./assets/arrivee-bande.avif";
import arrivee from "./assets/arrivee.avif";
import bandeCarte from "./assets/carte-bande.avif";
import carte from "./assets/carte.avif";
import cercle from "./assets/cercle.webp";
import bandeFente from "./assets/fente-bande.avif";
import outils from "./assets/outils.avif";
import bandePlaque from "./assets/plaque-bande.avif";
import plaque from "./assets/plaque.avif";
import bandePorte from "./assets/porte-bande.avif";
import porte from "./assets/porte.avif";
import "@/components/pro-landing/landing.css";
import "@/components/auth/access.css";
import "./signup-scene.css";

/**
 * L'arrivée de l'artisan : sa sacoche, ses outils, sa plaque, sa carte, la clé, le courrier, la cour.
 * `top` : couleur du haut de la bande, sur téléphone.
 */
const SCENES = {
  bag: { wide: sacoche, strip: bandeSacoche, top: "#07325a" },
  tools: { wide: porte, strip: bandePorte, top: "#10376a" },
  plate: { wide: plaque, strip: bandePlaque, top: "#c8a27b" },
  map: { wide: carte, strip: bandeCarte, top: "#cfa67c" },
  key: { wide: cle, strip: bandeCle, top: "#0a305c" },
  letter: { wide: panneau, strip: bandeFente, top: "#0d3f73" },
  open: { wide: arrivee, strip: bandeArrivee, top: "#2f3030" },
} as const satisfies Record<string, { wide: StaticImageData; strip: StaticImageData; top: string }>;

export type SceneName = keyof typeof SCENES;
const NAMES = Object.keys(SCENES) as SceneName[];

/** Scènes claires : le logo posé dessus, sur téléphone, garde ses couleurs. */
export const isSunny = (scene: SceneName) => scene === "plate" || scene === "map";

/**
 * La porte bleue de l'inscription des artisans (F-348) : à droite de la fiche sur grand écran, en
 * bande au-dessus d'elle sur téléphone. Une photo par étape, qui se fond dans la suivante ; celles
 * d'à côté (`near`) attendent, déjà chargées.
 */
export function SignupScene({
  scene,
  near = [],
  draft,
  tradeLabel,
}: {
  scene: SceneName;
  near?: readonly SceneName[];
  /** Choix de l'artisan : ses outils, sa plaque et son cercle les reprennent. */
  draft?: ArtisanSignupDraft;
  tradeLabel?: (code: string) => string | undefined;
}) {
  const extras: Partial<Record<SceneName, ReactNode>> = {
    tools: <Tools codes={draft?.tradeCodes ?? []} label={tradeLabel} />,
    plate: draft?.company?.name && <Engraving name={draft.company.name} />,
    map: (
      <img
        key={`${draft?.zoneMode} ${draft?.radiusKm}`}
        src={cercle.src}
        alt=""
        decoding="async"
        className="su-circle"
      />
    ),
    key: <img src={medaillon.src} alt="" decoding="async" className="ac-tag" />,
    letter: <img src={fente.src} alt="" loading="lazy" decoding="async" className="su-lower" />,
  };
  const { top } = SCENES[scene];
  return (
    <>
      <div
        aria-hidden="true"
        className="ac-photo su-photo"
        data-edge-top={top}
        style={{ "--top": top } as CSSProperties}
      >
        {NAMES.filter((name) => name === scene || near.includes(name)).map((name) => (
          <div
            key={name}
            className="su-layer"
            data-scene={name}
            data-on={name === scene ? "" : undefined}
          >
            <div className="su-box">
              <picture>
                <source media="(min-width: 64rem)" srcSet={SCENES[name].wide.src} />
                <img
                  src={SCENES[name].strip.src}
                  alt=""
                  decoding="async"
                  fetchPriority={name === scene ? "high" : "low"}
                  className="su-shot"
                />
              </picture>
              {extras[name]}
            </div>
          </div>
        ))}
        <Ceiling color={top} />
      </div>
      {scene === "letter" && (
        <div aria-hidden="true" className="ac-fob su-over" data-scene="letter">
          <div className="su-box">
            <div className="su-slit">
              <Slot flap={volet} />
            </div>
          </div>
        </div>
      )}
      {/* Remontée à chaque scène : derrière l'heure, sur iPhone, la couleur de la nouvelle photo. */}
      <EdgeBands key={scene} />
    </>
  );
}

/* ---------- La tringle à outils ---------- */

/** Place de chaque outil sur la photo et dans la planche, en % ; `pivot` : son crochet. */
const TOOLS = [
  { left: 6.54, width: 13.62, pivot: 52.3, x: 0, size: 851.96 }, // truelle
  { left: 16.06, width: 14.55, pivot: 66.1, x: 13.684, size: 797.25 }, // clé à molette
  { left: 27.25, width: 17.24, pivot: 61.2, x: 29.074, size: 671.04 }, // brosse
  { left: 40.92, width: 14.16, pivot: 65.5, x: 45.413, size: 819.81 }, // pince
  { left: 51.76, width: 16.6, pivot: 65.9, x: 61.048, size: 697.99 }, // scie
  { left: 63.87, width: 17.09, pivot: 64.6, x: 78.408, size: 678.91 }, // peigne à colle
  { left: 75.49, width: 21.04, pivot: 56.1, x: 100, size: 550 }, // marteau
] as const;

/** L'outil de chaque métier, puis un autre si le premier est déjà pris. */
const TOOL_OF: Record<string, readonly number[]> = {
  electricien: [3, 1],
  plombier: [1, 3],
  macon: [0, 6],
  climaticien: [1, 3],
  peintre: [2, 5],
  plaquiste: [4, 0],
  carreleur: [5, 0],
  menuisier: [4, 6],
  couvreur: [6, 4],
  etancheur: [2, 0],
  facadier: [0, 5],
  serrurier: [3, 1],
  terrassier: [6, 0],
  paysagiste: [4, 6],
};

/** Un métier choisi prend son outil : il se balance, et reçoit une étiquette au nom du métier. */
function Tools({
  codes,
  label,
}: {
  codes: readonly string[];
  label?: (code: string) => string | undefined;
}) {
  const taken = new Map<number, string>();
  for (const code of codes) {
    const free = [...(TOOL_OF[code] ?? []), 0, 1, 2, 3, 4, 5, 6].find((tool) => !taken.has(tool));
    if (free !== undefined) taken.set(free, code);
  }
  const order = [...taken.keys()];
  return (
    <div className="su-tools" data-some={taken.size ? "" : undefined}>
      {TOOLS.map((tool, i) => {
        const code = taken.get(i);
        return (
          <span
            key={tool.left}
            className="su-tool"
            data-taken={code ? "" : undefined}
            style={
              {
                "--n": String(i),
                "--pivot": `${tool.pivot}%`,
                left: `${tool.left}%`,
                width: `${tool.width}%`,
                backgroundImage: `url(${outils.src})`,
                backgroundPosition: `${tool.x}% 0`,
                backgroundSize: `${tool.size}% 100%`,
              } as CSSProperties
            }
          >
            {code && label?.(code) && (
              <span
                className="su-tag"
                data-name={label(code)}
                data-low={order.indexOf(i) % 2 ? "" : undefined}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}

/* ---------- La plaque ---------- */

/** Le nom de l'entreprise, gravé dans le laiton : sur deux lignes s'il est long. */
function Engraving({ name }: { name: string }) {
  const long = name.length > 19;
  const words = Math.max(...name.split(/\s+/).map((word) => word.length));
  const signs = long ? Math.max(words, Math.ceil(name.length / 2) + 3) : name.length;
  return (
    <div className="su-plate">
      <span
        key={name}
        className="su-engraved"
        data-name={name}
        style={{ "--signs": String(signs), "--tall": long ? "25cqh" : "31cqh" } as CSSProperties}
      />
    </div>
  );
}
