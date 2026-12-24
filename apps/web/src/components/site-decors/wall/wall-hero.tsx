import type { ReactNode } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import { Breadcrumbs, type Crumb } from "../../site/breadcrumbs";
import "../site-decors.css";
import { SunnyWall } from "./sunny-wall";
import "./wall-hero.css";

/**
 * Haut des pages sobres (textes légaux, espace partenaire) : le titre sur un mur au soleil (F-03).
 * `aside` : ce qui est accroché au mur, à droite du titre ou dessous sur téléphone.
 */
export function WallHero({
  id,
  eyebrow,
  title,
  subtitle,
  breadcrumbs,
  aside,
  children,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly Crumb[];
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="wh-hero" data-edge-top="#efd9b7" data-opening="ink">
      <SunnyWall>
        <div className="sd-wrap wh-body" data-aside={aside ? "" : undefined}>
          <div className="wh-text">
            {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
            {eyebrow && <p className="wh-eyebrow">{frenchSpacing(eyebrow)}</p>}
            <h1 id={id} className="wh-title">
              {frenchSpacing(title)}
            </h1>
            {subtitle && <p className="sd-lead wh-lead">{frenchSpacing(subtitle)}</p>}
            {children}
          </div>
          {aside}
        </div>
      </SunnyWall>
    </header>
  );
}
