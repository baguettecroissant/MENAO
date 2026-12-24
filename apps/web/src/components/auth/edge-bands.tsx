"use client";

import { useEffect } from "react";
import { followPage } from "../pro-landing/edges";

/** Derrière l'heure, sur iPhone : la couleur de la porte, puis celle de la fiche au défilement. */
export function EdgeBands() {
  useEffect(() => {
    const bands = followPage();
    let frame = 0;
    const ask = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        bands.move();
      });
    };
    bands.move();
    const later = setTimeout(ask, 400);
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      bands.stop();
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, []);
  return null;
}
