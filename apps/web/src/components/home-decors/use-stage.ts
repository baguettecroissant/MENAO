import { useEffect, useRef, type RefObject } from "react";

const calm = "(prefers-reduced-motion: reduce)";

/**
 * Scène collée à l'écran pendant qu'on traverse son bloc : `onMove` reçoit l'avancée, de 0 (la scène
 * se colle) à 1 (elle repart), à chaque défilement tant qu'elle est proche, puis la hauteur parcourue
 * et le bord où elle se colle (négatif si elle dépasse en haut de l'écran). Le bloc porte
 * `data-live` une fois la page prête ; jamais si la personne a demandé moins de mouvement.
 */
export function useStage(
  block: RefObject<HTMLElement | null>,
  onMove: (progress: number, height: number, top: number) => void,
): void {
  const latest = useRef(onMove);
  useEffect(() => {
    latest.current = onMove;
  });
  useEffect(() => {
    const element = block.current;
    if (!element || matchMedia(calm).matches) return;
    element.setAttribute("data-live", "");
    let near = false;
    const move = () => {
      if (!near) return;
      const box = element.getBoundingClientRect();
      const stage = element.firstElementChild!.clientHeight;
      const way = Math.max(1, box.height - stage);
      const top = parseFloat(getComputedStyle(element.firstElementChild!).top) || 0;
      latest.current(Math.min(1, Math.max(0, (top - box.top) / way)), way, top);
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        near = Boolean(entry?.isIntersecting);
        move();
      },
      { rootMargin: "60% 0px" },
    );
    watch.observe(element);
    const sizes = new ResizeObserver(move);
    sizes.observe(element);
    addEventListener("scroll", move, { passive: true });
    return () => {
      delete element.dataset.live;
      watch.disconnect();
      sizes.disconnect();
      removeEventListener("scroll", move);
    };
  }, [block]);
}

/**
 * Un bloc qui se replie (la scène laisse sa place à une photo) ne déplace pas ce que l'on regarde :
 * dedans, la photo prend la place de la scène ; plus bas, la suite de la page ne bouge pas.
 */
export function fold(block: HTMLElement, change: () => void): void {
  const page = document.documentElement;
  const before = block.getBoundingClientRect();
  page.style.overflowAnchor = "none";
  change();
  const after = block.getBoundingClientRect();
  if (before.top < 0) {
    const shift = before.bottom > innerHeight ? after.top : after.bottom - before.bottom;
    scrollBy({ top: shift, behavior: "instant" });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => (page.style.overflowAnchor = "")));
}

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
/** Part parcourue entre `from` et `to`, de 0 à 1. */
export const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const ease = (t: number) => t * t * (3 - 2 * t);
