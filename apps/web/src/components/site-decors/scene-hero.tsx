import type { CSSProperties, ReactNode } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../decors/page/shot";
import { Breadcrumbs, type Crumb } from "../site/breadcrumbs";
import { Floor } from "../pro-landing/edges";
import "../pro-landing/landing.css";
import "../home-decors/home.css";
import { ScenePicture } from "./scene-picture";
import "./site-decors.css";

/** « 249 181 75 » en `#f9b54b`. */
const hex = (wall: string) =>
  `#${wall
    .split(" ")
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")}`;

/**
 * Haut des pages du site (F-03) : une photo du même Nice que l'accueil, le titre à gauche sur un mur
 * vide. Il reste en place pendant que la suite de la page glisse par-dessus ; « short » : un bandeau.
 */
export function SceneHero({
  id,
  eyebrow,
  title,
  accent,
  subtitle,
  breadcrumbs,
  actions,
  foot,
  shot,
  drawing,
  wall,
  floor,
  tone = "ink",
  size = "full",
  wideAt,
  tallAt,
  textWidth,
  height,
  room,
  lift,
  stack = false,
  children,
}: {
  id: string;
  /** Petite ligne au-dessus du titre. */
  eyebrow?: string;
  title: string;
  accent?: string;
  subtitle?: ReactNode;
  breadcrumbs?: readonly Crumb[];
  actions?: ReactNode;
  /** Lignes sous les boutons. */
  foot?: ReactNode;
  /** La photo ; sans elle, `children` porte le décor. */
  shot?: Shot;
  /** Le même cadre en dessin d'architecte : à l'arrivée, le plan devient la photo. */
  drawing?: Shot;
  /** Couleur du mur, derrière le texte et l'heure de l'iPhone : trois composantes, « r g b ». */
  wall: string;
  /** Couleur du bas d'une scène plein écran, sous la barre d'adresse de l'iPhone (`#rrggbb`). */
  floor?: string;
  tone?: "ink" | "light";
  size?: "full" | "short";
  wideAt?: string;
  tallAt?: string;
  /** Part de l'écran laissée au texte, sur grand écran. */
  textWidth?: string;
  /** Hauteur d'un bandeau « short », sur grand écran. */
  height?: string;
  /** Hauteur de la photo sous le texte, sur téléphone. */
  room?: string;
  /** Hauteur laissée libre sous le texte d'un bandeau, sur grand écran (une table, un comptoir). */
  lift?: string;
  /** Bandeau au texte long : jusqu'à la tablette debout, la photo passe entière sous le texte. */
  stack?: boolean;
  children?: ReactNode;
}) {
  // Un bandeau garde la photo à droite du texte dès la tablette.
  const wideFrom = size === "short" ? "(min-width: 40rem)" : undefined;
  // Titre et chapeau ; sur le plan, la même mise en page en blanc, muette.
  const copy = (drawn: boolean) => {
    const Title = drawn ? "p" : "h1";
    return (
      <div className="sd-text">
        {breadcrumbs && (
          <Breadcrumbs
            items={breadcrumbs}
            tone={drawn || tone === "light" ? "inverse" : "default"}
          />
        )}
        {eyebrow && <p className="sd-eyebrow">{frenchSpacing(eyebrow)}</p>}
        <Title id={drawn ? undefined : id} className="sd-title">
          {frenchSpacing(title)}
          {accent && <> {frenchSpacing(accent)}</>}
        </Title>
        {subtitle && (
          <p className="sd-lead">
            {typeof subtitle === "string" ? frenchSpacing(subtitle) : subtitle}
          </p>
        )}
        {actions && <div className="sd-actions">{actions}</div>}
        {foot}
      </div>
    );
  };
  return (
    <header
      className="sd-hero"
      data-tone={tone}
      data-size={size}
      data-drawn={drawing ? "" : undefined}
      data-stack={stack ? "" : undefined}
      data-edge-top={hex(wall)}
      data-edge-bottom={floor}
      data-head={tone}
      data-opening={tone}
      style={
        {
          "--wall": wall,
          "--wide-at": wideAt,
          "--tall-at": tallAt,
          "--text-width": textWidth,
          "--short": height,
          "--room": room,
          "--lift": lift,
        } as CSSProperties
      }
    >
      {shot && (
        <ScenePicture
          shot={shot}
          priority
          wideFrom={wideFrom}
          className="sd-picture"
          photoClassName="sd-photo"
        />
      )}
      <span aria-hidden="true" className="sd-veil" />
      {drawing && (
        <>
          <div aria-hidden="true" inert className="sd-drawing">
            <ScenePicture shot={drawing} priority wideFrom={wideFrom} photoClassName="sd-photo" />
            {copy(true)}
          </div>
          <span aria-hidden="true" className="sd-beam" />
        </>
      )}
      {copy(false)}
      {children}
      {floor && <Floor color={floor} />}
    </header>
  );
}
