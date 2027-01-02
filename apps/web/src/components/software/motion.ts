"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Un montant qui défile jusqu'à sa nouvelle valeur, en euros ronds pendant le trajet. */
export function useCounted(cents: number): number {
  const [shown, setShown] = useState(cents);
  const current = useRef(cents);
  useEffect(() => {
    const from = current.current;
    if (from === cents) return;
    const started = performance.now();
    const length = calm() ? 0 : 450;
    let frame = requestAnimationFrame(function step(now) {
      const part = length === 0 ? 1 : Math.min(1, Math.max(0, (now - started) / length));
      const eased = 1 - (1 - part) ** 3;
      const value = part === 1 ? cents : Math.round((from + (cents - from) * eased) / 100) * 100;
      current.current = value;
      setShown(value);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [cents]);
  return shown;
}

/** Appelle `onSeen` une fois, quand la moitié de l'élément est à l'écran. */
export function useSeenOnce(target: RefObject<Element | null>, onSeen: () => void) {
  const seen = useEffectEvent(onSeen);
  useEffect(() => {
    if (!target.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        seen();
      },
      { threshold: 0.45 },
    );
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target]);
}
