import { useEffect, useState } from "react";

/** Hauteur occupée en bas de l'écran, au droit de la sonnette, par une barre d'action ou un bouton. */
function dockHeight(): number {
  const bottom = window.innerHeight;
  for (const up of [6, 48]) {
    for (const start of document.elementsFromPoint(window.innerWidth - 46, bottom - up)) {
      if (start.closest("[data-agent]")) continue;
      for (let node: Element | null = start; node && node !== document.body;) {
        const { position } = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const held = position === "fixed" || position === "sticky";
        if (held && box.bottom >= bottom - 32 && box.height < bottom / 2) return bottom - box.top;
        node = node.parentElement;
      }
    }
  }
  return 0;
}

/**
 * Place à laisser sous la sonnette : bien des écrans ont en bas une barre (total d'un devis, saisie
 * d'un message) ou un bouton rond (agenda) qu'elle ne doit pas couvrir.
 */
export function useDock(pathname: string): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    let timer = 0;
    const measure = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHeight(Math.round(dockHeight())), 120);
    };
    measure();
    const content = document.getElementById("contenu");
    const seen = new MutationObserver(measure);
    if (content) seen.observe(content, { childList: true, subtree: true });
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname]);
  return height;
}
