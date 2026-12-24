"use client";

import { skyMoment, type SkyMoment } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { BAY_BOATS, BAY_VIEWS } from "./views";
import "./bay.css";

/** Repère d'un chantier : son lien, son titre, son état et la photo de son métier. */
export type BayMark = {
  id: string;
  href: Route;
  title: string;
  state: string;
  photo: string | null;
};

/** Un repère par chantier, trois au plus : leurs toits sont dans la feuille de style. */
const MARKS = 3;

const BOATS = ["ferry", "pointu", "sloop"] as const;

/**
 * Le décor glisse à peine avec la souris et le défilement. Rien si la personne a demandé moins
 * d'animations ; la boucle s'arrête dès que tout est en place.
 */
function useDrift() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let at = 0;
    let to = 0;
    const paint = () => {
      frame = 0;
      at += (to - at) * 0.07;
      if (Math.abs(to - at) < 0.002) at = to;
      el.style.setProperty("--mx", at.toFixed(3));
      el.style.setProperty("--sy", String(Math.round(Math.min(window.scrollY, 700))));
      if (at !== to) frame = requestAnimationFrame(paint);
    };
    const ask = () => {
      frame ||= requestAnimationFrame(paint);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      to = (event.clientX / window.innerWidth) * 2 - 1;
      ask();
    };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  return ref;
}

/** Un plan du décor : image du téléphone, puis image large. */
function Plane({ wide, tall, className }: { wide: string; tall: string; className: string }) {
  return (
    <div className={`bay-plane ${className}`}>
      <picture>
        <source media="(max-width: 639px)" srcSet={tall} />
        {/* eslint-disable-next-line @next/next/no-img-element -- images précompressées (spec §4.4) */}
        <img src={wide} alt="" decoding="async" fetchPriority="high" />
      </picture>
    </div>
  );
}

function Scene({ moment, marks }: { moment: SkyMoment; marks: readonly BayMark[] }) {
  const ref = useDrift();
  const view = BAY_VIEWS[moment];
  return (
    // Décor seul : les repères doublent les cartes des chantiers, plus bas, pour la souris et le doigt.
    <div className="bay" data-moment={moment} ref={ref} aria-hidden="true">
      <div className="bay-fit">
        <Plane {...view.far} className="bay-far" />
        <span className="bay-beam" />
        {BOATS.map((boat) => (
          <span
            key={boat}
            className={`bay-boat ${boat === "pointu" ? "bay-boat-back" : ""}`}
            data-boat={boat}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- images précompressées (spec §4.4) */}
            <img src={BAY_BOATS[moment][boat]} alt="" decoding="async" />
          </span>
        ))}
      </div>
      <div className="bay-shade" />
      <div className="bay-fit">
        <Plane {...view.town} className="bay-town" />
        {marks.slice(0, MARKS).map((mark, i) => (
          <Link
            key={mark.id}
            href={mark.href}
            tabIndex={-1}
            className="bay-mark"
            style={{ "--i": String(i) } as CSSProperties}
          >
            <span className="bay-mark-in">
              <span className="bay-mark-label">
                {mark.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL signée ou photo précompressée (spec §4.4)
                  <img src={mark.photo} alt="" />
                ) : (
                  <span className="bay-mark-blank bg-primary-soft" />
                )}
                <span className="bay-mark-text">
                  <b>{mark.title}</b>
                  <span>{mark.state}</span>
                </span>
              </span>
              <span className="bay-mark-stem" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Couverture de l'accueil particulier (F-353, ADR 0535) : la baie de Nice vue des toits, à l'heure
 * qu'il est là-bas (aube, jour, soir ou nuit), et un repère par chantier en cours. `tall` : plus
 * haute, pour la saisie d'un projet.
 */
export function BayHead({
  now,
  marks = [],
  tall = false,
  labelledBy,
  children,
}: {
  now: Date;
  marks?: readonly BayMark[];
  tall?: boolean;
  labelledBy?: string;
  children?: ReactNode;
}) {
  return (
    <div className="bay-scope">
      <section aria-labelledby={labelledBy} className={`bay-head ${tall ? "bay-head-new" : ""}`}>
        <Scene moment={skyMoment(now)} marks={marks} />
        {children}
      </section>
    </div>
  );
}
