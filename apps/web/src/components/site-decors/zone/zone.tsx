import { ArrowRight } from "lucide-react";
import type { StaticImageData } from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { COMMUNE_COORDS } from "@/lib/site/commune-coords";
import { frenchSpacing } from "@/lib/site/typography";
import type { Commune } from "../../home-decors/relief/places";
import { InView } from "../../pro-landing/in-view";
import {
  BEYOND_PATHS,
  BORDER_PATHS,
  COAST_PATH,
  ISLAND_PATHS,
  MAP_HEIGHT,
  MAP_WIDTH,
  mapPoint,
  SEA_PATH,
} from "./riviera-map";
import "./zone.css";

const t = fr.home.zone;
const about = fr.pages.about;

/**
 * Place des noms sur la carte. Sur la côte, le nom s'écrit en mer au bout d'un trait, comme une cote
 * d'architecte ; dans les terres, à côté du point.
 */
const NAMES: Record<string, { at: readonly [number, number]; align: "start" | "end" }> = {
  "06083": { at: [862, 132], align: "start" }, // Menton
  "06012": { at: [800, 196], align: "start" }, // Beausoleil
  "06088": { at: [580, 199], align: "start" }, // Nice
  "06123": { at: [612, 304], align: "start" }, // Saint-Laurent-du-Var
  "06027": { at: [573, 345], align: "start" }, // Cagnes-sur-Mer
  "06161": { at: [534, 386], align: "start" }, // Villeneuve-Loubet
  "06004": { at: [512, 428], align: "start" }, // Antibes
  "06155": { at: [470, 492], align: "start" }, // Vallauris
  "06029": { at: [392, 536], align: "start" }, // Cannes
  "06079": { at: [268, 590], align: "start" }, // Mandelieu-la-Napoule
  "06030": { at: [287, 420], align: "end" }, // Le Cannet
  "06085": { at: [287, 388], align: "end" }, // Mougins
  "06069": { at: [224, 299], align: "end" }, // Grasse
  "06157": { at: [402, 198], align: "end" }, // Vence
  "06033": { at: [514, 102], align: "start" }, // Carros
};
/** Noms écrits sur la petite carte des téléphones ; les autres sont dans la liste. */
const SMALL: Record<string, { at: readonly [number, number]; align: "start" | "end" }> = {
  "06083": { at: [802, 86], align: "end" },
  "06088": { at: [548, 196], align: "end" },
  "06004": { at: [470, 424], align: "start" },
  "06029": { at: [398, 548], align: "start" },
  "06069": { at: [218, 310], align: "end" },
};
/** Communes en mer au bout d'un trait. */
const CALLOUTS = ["06083", "06012", "06123", "06027", "06161", "06004", "06155", "06029", "06079"];
const WATERLINES = [44, 31, 20, 11];

/** Bouton vers la liste des communes, sous le texte de l'accueil. */
const all = (
  <ButtonLink href="/villes" size="lg" className="mt-2 self-start">
    {t.all}
    <ArrowRight aria-hidden="true" className="size-4" />
  </ButtonLink>
);

/**
 * « Où intervient MENAO ? » (ADR 0264) : le vrai trait de côte des Alpes-Maritimes se dessine sur une
 * feuille posée sur la table, et chaque commune s'entoure au crayon rouge. Les noms sont des liens,
 * sauf si `href` est `null`. Sur les pages d'un métier, `name` donne le libellé complet du lien.
 */
export function Zone({
  communes,
  sheet,
  id = "home-zone",
  title = about.areaTitle,
  text = about.area,
  action = all,
  href = (commune) => `/villes#${commune.slug}`,
  name,
  highlight = "nice",
  className = "pt-24 lg:pt-40",
}: {
  communes: readonly Commune[];
  sheet: StaticImageData;
  id?: string;
  title?: string;
  text?: string;
  action?: ReactNode;
  href?: ((commune: Commune) => string) | null;
  name?: (commune: Commune) => string;
  /** Commune entourée plus grand. */
  highlight?: string;
  className?: string;
}) {
  const places = communes
    .flatMap((commune) => {
      const coords = COMMUNE_COORDS[commune.code_insee];
      return coords ? [{ ...commune, ...mapPoint(coords) }] : [];
    })
    .sort((a, b) => a.x - b.x);
  return (
    <section aria-labelledby={id} className={className}>
      <div className="hz-sheet" style={{ "--sheet": `url(${sheet.src})` } as CSSProperties}>
        <div className="hz-text">
          <h2 id={id} className="hh-title pl-rise">
            {frenchSpacing(title)}
          </h2>
          <p className="hh-lead pl-rise">{frenchSpacing(text)}</p>
          {action}
        </div>
        <InView amount={0.3} className="hz-map">
          <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true" className="hz-drawing">
            <defs>
              <mask
                id="hz-waves"
                maskUnits="userSpaceOnUse"
                x="-80"
                y="-80"
                width="1200"
                height="800"
              >
                {WATERLINES.map((w) => (
                  <g key={w} fill="none" strokeLinejoin="round">
                    {[COAST_PATH, ...BEYOND_PATHS, ...ISLAND_PATHS].map((d) => (
                      <path key={d} d={d} stroke="#fff" strokeWidth={w * 2} />
                    ))}
                    {[COAST_PATH, ...BEYOND_PATHS, ...ISLAND_PATHS].map((d) => (
                      <path key={d} d={d} stroke="#000" strokeWidth={w * 2 - 2.2} />
                    ))}
                  </g>
                ))}
              </mask>
              <clipPath id="hz-sea">
                <path d={SEA_PATH} />
              </clipPath>
              {/* Le lavis s'éclaircit vers les bords de la feuille ; la limite du département, vers le titre. */}
              <linearGradient id="hz-right" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0.72" stopColor="#fff" />
                <stop offset="0.93" stopColor="#000" />
              </linearGradient>
              <linearGradient id="hz-low" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0.72" stopColor="#000" stopOpacity="0" />
                <stop offset="0.87" stopColor="#000" />
              </linearGradient>
              <radialGradient
                id="hz-title"
                cx="130"
                cy="110"
                r="330"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0.74" stopColor="#000" />
                <stop offset="1" stopColor="#fff" />
              </radialGradient>
              {[
                ["hz-wash", ["hz-right", "hz-low"]] as const,
                ["hz-free", ["hz-title"]] as const,
              ].map(([id, fills]) => (
                <mask
                  key={id}
                  id={id}
                  maskUnits="userSpaceOnUse"
                  x="-80"
                  y="-80"
                  width="1200"
                  height="800"
                >
                  {fills.map((fill) => (
                    <rect
                      key={fill}
                      x="-80"
                      y="-80"
                      width="1200"
                      height="800"
                      fill={`url(#${fill})`}
                    />
                  ))}
                </mask>
              ))}
            </defs>
            <g mask="url(#hz-wash)">
              <g clipPath="url(#hz-sea)">
                <path d={SEA_PATH} className="hz-water" />
                <rect
                  x="-80"
                  y="-80"
                  width="1200"
                  height="800"
                  mask="url(#hz-waves)"
                  className="hz-waves"
                />
              </g>
            </g>
            <g className="hz-borders">
              {BORDER_PATHS.map((d) => (
                <path key={d} d={d} className="hz-border" />
              ))}
            </g>
            {BEYOND_PATHS.map((d) => (
              <path key={d} d={d} className="hz-beyond" />
            ))}
            {ISLAND_PATHS.map((d) => (
              <path key={d} d={d} pathLength={1} className="hz-island pl-draw" />
            ))}
            <path d={COAST_PATH} pathLength={1} className="hz-coast pl-draw" />
            {places.map((place, k) => {
              const spot = NAMES[place.code_insee];
              const d = 700 + k * 90;
              const call = spot && CALLOUTS.includes(place.code_insee);
              const main = place.slug === highlight;
              const r = main ? 15 : 9.5;
              return (
                <g key={place.slug} style={{ "--d": d, "--t": "0.5s" } as CSSProperties}>
                  {call && (
                    <path
                      d={`M${place.x + r * 0.72} ${place.y + r * 0.72}L${spot.at[0] - 26} ${spot.at[1]}H${spot.at[0] - 7}`}
                      pathLength={1}
                      className="hz-callout pl-draw"
                    />
                  )}
                  <circle
                    cx={place.x}
                    cy={place.y}
                    r={main ? 4.2 : 2.8}
                    className="hz-dot pl-pop"
                  />
                  {/* Cercle tracé à main levée, un peu ouvert. */}
                  <path
                    d={`M${place.x + r * 0.98} ${place.y - r * 0.3}c${r * 0.1} ${r * 0.8} ${-r * 0.5} ${r * 1.35} ${-r * 1.06} ${r * 1.32}s${-r * 1.02} ${-r * 0.5} ${-r * 0.98} ${-r * 1.08}s${r * 0.6} ${-r * 0.98} ${r * 1.14} ${-r * 0.94}s${r * 1} ${r * 0.42} ${r * 1.02} ${r * 1.06}`}
                    pathLength={1}
                    className="hz-ring pl-draw"
                  />
                  {SMALL[place.code_insee] && (
                    <text
                      x={SMALL[place.code_insee]!.at[0]}
                      y={SMALL[place.code_insee]!.at[1]}
                      textAnchor={SMALL[place.code_insee]!.align}
                      className="hz-mark pl-in"
                    >
                      {place.nom}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <ul aria-label={t.communesLabel} className="hz-names" data-full={name ? "" : undefined}>
            {places.map((place, k) => {
              const spot = NAMES[place.code_insee];
              const main = place.slug === highlight;
              const label = name ? (
                <>
                  <span className="hz-full">{name(place)}</span>
                  <span aria-hidden="true" className="hz-short">
                    {place.nom}
                  </span>
                </>
              ) : (
                place.nom
              );
              // À droite du repère, dont le cercle est plus grand pour la commune mise en avant.
              const beside = place.x + (main ? 21 : 14);
              return (
                <li
                  key={place.slug}
                  className="pl-in"
                  data-align={spot?.align}
                  data-main={main || undefined}
                  style={
                    {
                      "--d": 900 + k * 90,
                      "--x": `${(((spot?.at[0] ?? beside) / MAP_WIDTH) * 100).toFixed(2)}%`,
                      "--y": `${(((spot?.at[1] ?? place.y) / MAP_HEIGHT) * 100).toFixed(2)}%`,
                    } as CSSProperties
                  }
                >
                  {href ? (
                    <Link href={href(place) as AnyRoute} className="hz-name">
                      {label}
                    </Link>
                  ) : (
                    <span className="hz-name">{label}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </InView>
      </div>
    </section>
  );
}
