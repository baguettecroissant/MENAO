"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Piste des étapes (F-348) : l'image reste en place pendant qu'on défile, et `--p` va de 0 au nombre
 * d'étapes. Tout le reste (voile, barres, texte affiché) est en CSS, dans steps.css. Sans
 * JavaScript, ou si la personne a demandé moins de mouvement, la liste est posée sous l'image finale.
 */
export function StepsTrack({
  count,
  edge,
  children,
}: {
  count: number;
  /** Couleurs du haut de l'image, du début à la fin (voir pro-landing/edges.tsx). */
  edge: string;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    let frame = 0;
    const follow = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const stage = element.firstElementChild?.clientHeight ?? innerHeight;
      const run = Math.max(1, box.height - stage);
      const p = Math.min(1, Math.max(0, -box.top / run)) * count;
      element.style.setProperty("--p", p.toFixed(4));
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(follow);
    };
    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) addEventListener("scroll", ask, { passive: true });
        else removeEventListener("scroll", ask);
        ask();
      },
      { rootMargin: "20%" },
    );
    near.observe(element);
    addEventListener("resize", ask);
    return () => {
      near.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, [count]);
  return (
    <div ref={track} className="ws-track" data-edge-top={edge}>
      {children}
    </div>
  );
}
