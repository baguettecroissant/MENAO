import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import type { Shot } from "../decors/page/shot";
import "../pro-landing/landing.css";
import "../home-decors/home.css";
import { ScenePicture } from "./scene-picture";
import "./site-decors.css";

const t = fr.site.cta;

/** Fin des pages du site (F-03) : le décor de la page, le soir, et l'appel à décrire son projet. */
export function PageClosing({
  id,
  shot,
  ground,
  layout = "left",
  drop,
  title = t.title,
  text = t.text,
  action = { href: "/recherche", label: t.action },
  secondary,
  reassurance = t.reassurance,
  children,
}: {
  id: string;
  shot: Shot;
  /** Couleur du mur ou du ciel derrière le texte : trois composantes, « r g b ». */
  ground: string;
  layout?: "left" | "top";
  drop?: string;
  title?: string;
  text?: string;
  action?: { href: string; label: string };
  secondary?: { href: string; label: string };
  reassurance?: readonly string[];
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="hc-scene"
      data-head="light"
      data-layout={layout}
      style={{ "--ground": ground, "--drop": drop } as CSSProperties}
    >
      <div className="hc-picture">
        <ScenePicture shot={shot} photoClassName="hc-photo" />
        <span aria-hidden="true" className="hc-shade" />
        {children}
      </div>
      <div className="hc-text">
        <h2 id={id} className="hh-title pl-rise">
          {frenchSpacing(title)}
        </h2>
        <p className="hh-lead">{frenchSpacing(text)}</p>
        <div className="sd-close-actions">
          <Link href={action.href as AnyRoute} className="sd-close-button group">
            {action.label}
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover:translate-x-0.5"
            />
          </Link>
          {secondary && (
            <Link href={secondary.href as AnyRoute} className="sd-close-quiet">
              {secondary.label}
            </Link>
          )}
        </div>
        {reassurance.length > 0 && (
          <ul className="hc-points">
            {reassurance.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check aria-hidden="true" strokeWidth={3} className="size-4 text-[#8ff0c2]" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
