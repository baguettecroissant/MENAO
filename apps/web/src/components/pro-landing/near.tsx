"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";

/**
 * Bloc bientôt à l'écran (F-362) : `data-near` arrive un écran et demi à l'avance. Les photos posées
 * en fond ne se chargent pas à la demande comme une balise `<img>` : la feuille de style attend ce
 * repère pour les demander.
 */
export function Near(props: ComponentPropsWithoutRef<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        element.dataset.near = "";
        watch.disconnect();
      },
      { rootMargin: "150% 0px" },
    );
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return <div ref={ref} {...props} />;
}
