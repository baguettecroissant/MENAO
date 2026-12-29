"use client";

import { skyMoment, type SkyMoment } from "@menao/core";
import { useEffect, useRef, type ReactNode } from "react";
import { BAY_BOATS, BAY_PLANES } from "./views";
import "./bay.css";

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
        <img src={wide} alt="" decoding="async" fetchPriority="high" />
      </picture>
    </div>
  );
}

function Scene({ moment }: { moment: SkyMoment }) {
  const ref = useDrift();
  const planes = BAY_PLANES[moment];
  return (
    <div className="bay" data-view="city" data-moment={moment} ref={ref} aria-hidden="true">
      <div className="bay-fit">
        <Plane {...planes.far} className="bay-far" />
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
        <Plane {...planes.town} className="bay-town" />
      </div>
    </div>
  );
}

/**
 * Couverture de la « Vue d'ensemble » de l'équipe (F-359, ADR 0540) : toute la ville et sa baie, à
 * la même heure, vues de la colline du Château.
 */
export function CityHead({
  now,
  labelledBy,
  flat = false,
  children,
}: {
  now: Date;
  labelledBy?: string;
  /** La suite de la page ne mord pas sur l'image. */
  flat?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="bay-scope">
      <section
        aria-labelledby={labelledBy}
        className={`bay-head bay-head-city ${flat ? "bay-head-flat" : ""}`}
      >
        <Scene moment={skyMoment(now)} />
        {children}
      </section>
    </div>
  );
}
