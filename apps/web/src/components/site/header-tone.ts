"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { followPage } from "../pro-landing/edges";
import { onSceneRelit } from "./header-refresh";

/** Milieu du menu, en pixels depuis son bord bas. */
const MIDDLE = 32;
/** Haut du menu, en pixels depuis le haut de l'écran : un petit texte peut y passer seul. */
const TOP = 13;
/** Part de l'écran où un temps du récit prend la main : sa lumière est alors à mi-chemin. */
const TAKES_OVER = 0.4;

/** Là où l'on regarde si un texte passe derrière le menu, en parts de sa largeur. */
const LOOKS = [0.14, 0.5, 0.84];
const TEXT = "h1, h2, h3, h4, p, li, a, button, label, textarea, summary, dt, dd, blockquote";

/** Défilement : une lecture au plus tous les tant de millisecondes… */
const EVERY = 90;
/** … puis à l'arrêt, et une fois éteints les textes qui mettent plus longtemps à s'effacer. */
const RESTS = [140, 600];

/**
 * Un texte encore visible : dans un récit, il s'efface de lui-même avant d'arriver en haut. Un objet
 * de couleur accroché au mur (`data-solid`) compte aussi.
 */
function isText(one: Element): boolean {
  if (!one.closest(`${TEXT}, [data-solid]`)) return false;
  const story = one.closest("[data-fade], [data-beat]");
  for (let node: Element | null = story && one; node; node = node.parentElement) {
    if (node instanceof HTMLElement && Number(node.style.opacity || 1) <= 0.15) return false;
    if (node === story) break;
  }
  return true;
}

/** Dans un récit, la lumière du temps suivant arrive avant que son texte n'atteigne le menu. */
function litBeat(beat: HTMLElement): HTMLElement {
  let current = beat;
  let next = beat.nextElementSibling;
  while (
    next instanceof HTMLElement &&
    next.matches("[data-beat][data-head]") &&
    next.getBoundingClientRect().top <= innerHeight * TAKES_OVER
  ) {
    current = next;
    next = next.nextElementSibling;
  }
  return current;
}

/**
 * Couleur du menu, posé sans cadre sur la page (F-01) : il prend celle qu'annonce le bloc qui passe
 * dessous (`data-head` : « light », texte blanc ; « ink », texte foncé ; « wall », foncé sur un mur).
 * Partout ailleurs, « page » : texte foncé, et la page s'estompe derrière lui. `data-scrolled` : le grand logo se réduit ;
 * `data-over` : un texte passe derrière lui.
 */
export function useHeaderTone() {
  const bar = useRef<HTMLElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const node = bar.current!;
    const clock = followPage({ veil: true });
    let frame = 0;
    let rests: ReturnType<typeof setTimeout>[] = [];
    let last = 0;
    const shrink = () => node.toggleAttribute("data-scrolled", scrollY > 24);
    const read = () => {
      frame = 0;
      last = performance.now();
      shrink();
      const y = node.getBoundingClientRect().bottom - MIDDLE;
      const at = (part: number, line = y) =>
        document
          .elementsFromPoint(innerWidth * part, line)
          .filter((one) => !node.contains(one) && !one.closest(".pl-band"));
      const under = at(0.55)[0];
      const beat = under?.closest<HTMLElement>("[data-beat][data-head]");
      const block = beat ? litBeat(beat) : under?.closest<HTMLElement>("[data-head]");
      const tone = block?.dataset.head ?? "page";
      if (node.dataset.tone !== tone) node.dataset.tone = tone;
      node.toggleAttribute(
        "data-over",
        LOOKS.some((part) => at(part).some(isText) || at(part, TOP).some(isText)),
      );
      clock.move();
    };
    const ask = () => {
      frame ||= requestAnimationFrame(read);
    };
    // Une fois la page arrêtée, on relit : la scène du dessous a pu changer juste après nous.
    const follow = () => {
      shrink();
      if (performance.now() - last > EVERY) ask();
      rests.forEach(clearTimeout);
      rests = RESTS.map((delay) => setTimeout(ask, delay));
    };
    read();
    // Une page qui arrive par morceaux : on regarde encore après son affichage.
    const later = [150, 600, 1500].map((delay) => setTimeout(ask, delay));
    addEventListener("scroll", follow, { passive: true });
    addEventListener("resize", ask);
    const forget = onSceneRelit(ask);
    return () => {
      forget();
      cancelAnimationFrame(frame);
      [...rests, ...later].forEach(clearTimeout);
      clock.stop();
      removeEventListener("scroll", follow);
      removeEventListener("resize", ask);
    };
  }, [pathname]);
  return bar;
}
