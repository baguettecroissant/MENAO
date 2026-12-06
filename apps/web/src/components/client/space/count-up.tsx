"use client";

import { useEffect, useState } from "react";

const DURATION_MS = 600;

/**
 * Chiffre qui défile jusqu'à sa valeur à l'ouverture (0,6 s, lot 96), aussitôt affiché si le
 * système demande moins d'animations. La valeur finale est lue telle quelle par les lecteurs
 * d'écran. `format` met en forme la valeur courante.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    // Moins d'animations demandé : la valeur finale dès la première image.
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : DURATION_MS;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden="true">{format(shown ?? 0)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
