import { createContext, useCallback, useContext, useRef, type RefObject } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";

/**
 * Ce qui vient de s'ouvrir en bas de l'écran remonte dans la partie visible (F-455) : une ligne
 * dépliée sous le pied d'écran donnait l'impression de ne pas répondre. Sans effet hors d'un écran
 * qui défile (`FicheScreen`).
 */
type Reveal = (view: HostInstance | null) => void;

export const RevealContext = createContext<Reveal>(() => {});
export const useReveal = () => useContext(RevealContext);

/** Espace gardé autour de ce qui est montré. */
const ROOM = 16;

/** Côté écran : la position du défilement, et de quoi faire remonter un bloc de son contenu. */
export function useRevealScroll(scroller: RefObject<ScrollViewInstance | null>) {
  const at = useRef({ y: 0, height: 0 });
  const reveal = useCallback<Reveal>(
    (view) => {
      const inner = scroller.current?.getInnerViewRef();
      if (!view || !inner) return;
      view.measureLayout(inner, (_x, top, _width, height) => {
        const { y, height: shown } = at.current;
        const bottom = top + height + ROOM;
        if (shown === 0 || bottom <= y + shown) return;
        // Plus haut que l'écran : son début en haut, pas sa fin.
        const next = Math.min(top - ROOM, bottom - shown);
        if (next > y) scroller.current?.scrollTo({ y: next, animated: true });
      });
    },
    [scroller],
  );
  /** À appeler quand l'écran défile (`y`) et quand sa hauteur change (`height`). */
  const moved = useCallback((next: { y?: number; height?: number }) => {
    at.current = { ...at.current, ...next };
  }, []);
  return { moved, reveal };
}
