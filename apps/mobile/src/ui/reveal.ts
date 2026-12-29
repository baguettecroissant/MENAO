import { createContext, useCallback, useContext, useEffect, useRef, type RefObject } from "react";
import type { HostInstance, ScrollViewInstance, ViewInstance } from "react-native";

/**
 * Ce qui vient de s'ouvrir en bas de l'écran remonte dans la partie visible (F-455) : une ligne
 * dépliée sous le pied d'écran donnait l'impression de ne pas répondre. Sans effet hors d'un écran
 * qui défile (`FicheScreen`).
 */
type Reveal = (view: HostInstance | null) => void;

export const RevealContext = createContext<Reveal>(() => {});
export const useReveal = () => useContext(RevealContext);

/**
 * Un champ refusé hors de l'écran : « Enregistrer » semblait ne pas répondre (F-455). Le premier
 * champ en erreur, le plus haut, est ramené sous les yeux.
 */
export const FirstErrorContext = createContext<Reveal>(() => {});

/** À poser sur le cadre d'un champ : il se montre quand son erreur apparaît. */
export function useErrorReveal(error: string | null | undefined) {
  const box = useRef<ViewInstance>(null);
  const show = useContext(FirstErrorContext);
  const wrong = Boolean(error);
  useEffect(() => {
    if (wrong) show(box.current);
  }, [wrong, show]);
  return box;
}

/** Espace gardé autour de ce qui est montré. */
const ROOM = 16;
/** Le temps qu'une ligne repliée s'ouvre et que toutes les erreurs du formulaire soient là. */
const ERRORS_MS = 120;

/** Côté écran : la position du défilement, et de quoi faire remonter un bloc de son contenu. */
export function useRevealScroll(
  scroller: RefObject<ScrollViewInstance | null>,
  /** Haut de l'écran couvert par une barre posée sur le contenu. */
  covered = 0,
) {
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
  const waiting = useRef<HostInstance[]>([]);
  const revealError = useCallback<Reveal>(
    (view) => {
      if (!view) return;
      waiting.current.push(view);
      if (waiting.current.length > 1) return;
      setTimeout(() => {
        const views = waiting.current;
        waiting.current = [];
        const inner = scroller.current?.getInnerViewRef();
        if (!inner) return;
        const found: { top: number; bottom: number }[] = [];
        let left = views.length;
        const done = () => {
          left -= 1;
          const first = found.sort((a, b) => a.top - b.top)[0];
          if (left > 0 || !first) return;
          const { y, height: shown } = at.current;
          if (first.top >= y + covered && first.bottom <= y + shown) return;
          const to = first.top - ROOM - covered;
          scroller.current?.scrollTo({ y: Math.max(0, to), animated: true });
        };
        for (const field of views) {
          field.measureLayout(
            inner,
            (_x, top, _width, height) => {
              if (height > 0) found.push({ top, bottom: top + height });
              done();
            },
            done,
          );
        }
      }, ERRORS_MS);
    },
    [scroller, covered],
  );
  /** À appeler quand l'écran défile (`y`) et quand sa hauteur change (`height`). */
  const moved = useCallback((next: { y?: number; height?: number }) => {
    at.current = { ...at.current, ...next };
  }, []);
  return { moved, reveal, revealError };
}
