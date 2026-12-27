"use client";

import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

/** Un objet à montrer : sa piste, sa valeur de départ et les valeurs par lesquelles la main passe. */
export type ToolDemo = {
  track: RefObject<HTMLDivElement | null>;
  min: number;
  max: number;
  step: number;
  rest: number;
  via: readonly number[];
  set: (value: number) => void;
};

/** Ce que le vrai curseur signale : on ne court pas après un objet qui bouge. */
export type ToolGrab = {
  onPointerEnter: (event: PointerEvent) => void;
  onPointerLeave: (event: PointerEvent) => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onFocus: (event: FocusEvent) => void;
  onKeyDown: () => void;
};

/** Secondes : la main se pose, chaque trajet, la main se retire, entre deux objets, entre deux tours. */
const LAND = 0.55;
const MOVE = 1.05;
const LEAVE = 0.35;
const BETWEEN = 0.35;
const PAUSE = 4;
/** Au-delà, l'objet reste posé avec ses flèches : la page ne bouge pas sans fin (WCAG 2.2.2). */
const ROUNDS = 3;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Démonstration des curseurs en forme d'outil (F-440) : tant que personne n'y a touché, chaque objet
 * bouge à son tour, tiré par une main, et le calcul suit. Tout s'arrête au premier réglage. Rien ne
 * bouge hors de l'écran, sous la souris ou le doigt, ni si le système demande moins d'animations.
 * Rend l'objet en cours (`active`), ce qu'il faut brancher sur chaque curseur (`grab`) et `stop`.
 */
export function useToolDemo(area: RefObject<HTMLElement | null>, tools: readonly ToolDemo[]) {
  const [active, setActive] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const held = useRef(false);
  /** L'objet qu'on vient d'attraper : lui seul garde la valeur où il en était. */
  const caught = useRef<number | null>(null);
  const latest = useRef(tools);
  useEffect(() => {
    latest.current = tools;
  });

  const stop = useCallback((index?: number) => {
    caught.current = index ?? null;
    setTouched(true);
  }, []);

  useEffect(() => {
    const element = area.current;
    if (!element || touched) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let last = 0;
    let time = 0;
    let round = 0;
    let index = 0;
    let shown: number | null = null;
    let value: number | null = null;

    const show = (next: number | null) => {
      if (shown === next) return;
      shown = next;
      setActive(next);
    };
    /** Repose l'objet en cours ; `keep` : à la valeur où il est, parce qu'on vient de l'attraper. */
    const settle = (keep: boolean) => {
      const tool = latest.current[index];
      tool?.track.current?.style.removeProperty("--live");
      if (tool && !keep && value !== null && value !== tool.rest) tool.set(tool.rest);
      value = null;
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // Onglet revenu au premier plan : pas de saut.
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (held.current) return;
      time += delta;
      const tool = latest.current[index];
      if (!tool || time < 0) return;
      const stops = [tool.rest, ...tool.via, tool.rest];
      const travel = (stops.length - 1) * MOVE;
      show(time < LAND + travel + LEAVE ? index : null);
      const t = Math.min(Math.max(time - LAND, 0), travel);
      const leg = Math.min(Math.floor(t / MOVE), stops.length - 2);
      const from = stops[leg] ?? tool.rest;
      const to = stops[leg + 1] ?? tool.rest;
      const at = from + (to - from) * ease(Math.min(t / MOVE - leg, 1));
      tool.track.current?.style.setProperty(
        "--live",
        String((at - tool.min) / (tool.max - tool.min)),
      );
      const rounded = tool.min + Math.round((at - tool.min) / tool.step) * tool.step;
      if (rounded !== (value ?? tool.rest)) tool.set(rounded);
      value = rounded;
      if (time < LAND + travel + LEAVE + BETWEEN) return;
      settle(false);
      index = (index + 1) % latest.current.length;
      time = 0;
      if (index === 0) {
        round += 1;
        time = -PAUSE;
        if (round >= ROUNDS) cancelAnimationFrame(frame);
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        cancelAnimationFrame(frame);
        if (entry?.isIntersecting) {
          round = 0;
          last = performance.now();
          frame = requestAnimationFrame(tick);
          return;
        }
        settle(false);
        show(null);
        index = 0;
        time = 0;
      },
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      settle(caught.current === index);
      show(null);
    };
  }, [area, touched]);

  const grab = (tool: number): ToolGrab => ({
    onPointerEnter: (event) => {
      if (event.pointerType === "mouse") held.current = true;
    },
    onPointerLeave: (event) => {
      if (event.pointerType === "mouse") held.current = false;
    },
    onPointerDown: () => {
      held.current = true;
    },
    onPointerUp: () => stop(tool),
    // Le doigt faisait défiler la page, il ne réglait rien.
    onPointerCancel: () => {
      held.current = false;
    },
    // Au clavier et au lecteur d'écran : la valeur ne change plus sous la personne.
    onFocus: (event) => {
      if (event.target.matches(":focus-visible")) stop(tool);
    },
    onKeyDown: () => stop(tool),
  });
  return { active, stop, grab };
}
