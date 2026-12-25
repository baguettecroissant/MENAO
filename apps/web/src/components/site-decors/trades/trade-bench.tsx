import type { CSSProperties, ReactNode } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import { ScenePicture } from "../scene-picture";
import { SITE } from "../shots";
import { TRADE_SHOTS } from "./shots";
import "../../home-decors/home.css";
import "../../pro-landing/landing.css";
import "./trade-bench.css";

/** L'artisan du métier au travail, les prestations écrites sur le mur à côté de lui (F-02). */
export function TradeBench({
  id,
  code,
  title,
  subtitle,
  children,
}: {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const shots = TRADE_SHOTS[code];
  return (
    <section aria-labelledby={id} className="px-2 pt-20 sm:px-3 lg:pt-36">
      <div className="tb-frame">
        <ScenePicture shot={shots?.scene ?? SITE} photoClassName="tb-photo pl-parallax" />
        <div
          className="tb-text"
          data-tight={shots?.free !== undefined || undefined}
          style={{ "--free": shots?.free } as CSSProperties}
        >
          <h2 id={id} className="hh-title pl-rise">
            {frenchSpacing(title)}
          </h2>
          <p className="hh-lead pl-rise">{frenchSpacing(subtitle)}</p>
          {children}
        </div>
      </div>
    </section>
  );
}
