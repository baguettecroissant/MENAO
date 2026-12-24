"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";

/**
 * Bloc animé quand il arrive à l'écran (F-348). Le serveur envoie l'état final : sans JavaScript,
 * ou si la personne a demandé moins de mouvement, rien ne bouge. Une fois la page prête, seuls les
 * blocs encore plus bas prennent leur état de départ (`data-view="off"`) et jouent une fois
 * (`data-view="on"`) : rien ne clignote sous les yeux du visiteur.
 */
export function InView({
  amount = 0.35,
  ...props
}: ComponentPropsWithoutRef<"div"> & {
  /** Part du bloc visible qui lance l'animation. */
  amount?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < innerHeight) return;
    element.dataset.view = "off";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        element.dataset.view = "on";
        observer.disconnect();
      },
      { threshold: amount },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [amount]);
  return <div ref={ref} {...props} />;
}
