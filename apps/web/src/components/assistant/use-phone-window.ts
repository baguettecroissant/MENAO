import { useEffect, useState, type RefObject } from "react";

/** Largeur où la fenêtre d'un assistant prend tout l'écran (`max-sm`). */
export const PHONE = "(max-width: 39.99rem)";

/**
 * Safari sur iPhone prolonge sous sa barre la couleur de ce qui est fixé au bas de l'écran, et garde
 * le blanc de la fenêtre après sa fermeture. Une bande invisible, le temps que le clavier descende,
 * le lui fait oublier.
 */
function clearToolbarColour() {
  const strip = document.createElement("div");
  strip.style.cssText = "position:fixed;inset:auto 0 0;height:14px;z-index:50;opacity:0";
  document.body.append(strip);
  window.setTimeout(() => strip.remove(), 700);
}

/** Clavier du téléphone ouvert : la partie visible est nettement plus courte que la page. */
function keyboardIsOpen() {
  const view = window.visualViewport;
  return !!view && view.scale < 1.01 && view.height < window.innerHeight - 80;
}

/**
 * Fenêtre plein écran sur téléphone : page derrière figée, clavier pris en compte, fermeture une
 * fois le clavier descendu. Rend `closing` (à poser en `data-closing`) et `close`.
 */
export function usePhoneWindow(windowRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const [closing, setClosing] = useState(false);
  // Clavier ouvert : il descend d'abord, la fenêtre reprenant tout l'écran, et elle ne se ferme
  // qu'ensuite. Fermée pendant ce mouvement, elle laisse parfois la page décalée dans Safari.
  useEffect(() => {
    if (!closing) return;
    const view = window.visualViewport;
    let timer = window.setTimeout(onClose, 900);
    const settle = () => {
      if (keyboardIsOpen()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(onClose, 100);
    };
    view?.addEventListener("resize", settle);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    return () => {
      view?.removeEventListener("resize", settle);
      window.clearTimeout(timer);
    };
  }, [closing, onClose]);
  // Plein écran sur téléphone : la page derrière ne défile plus. Le clavier ne réduit pas la page,
  // il la pousse vers le haut : la fenêtre prend alors la place restée visible, en-tête compris.
  useEffect(() => {
    if (!window.matchMedia(PHONE).matches) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    const { pathname } = window.location;
    const { scrollY } = window;
    root.style.overflow = "hidden";
    const view = window.visualViewport;
    const fit = (event: Event) => {
      const dialog = windowRef.current;
      if (!view || !dialog) return;
      const typing = keyboardIsOpen();
      dialog.style.top = typing ? `${view.offsetTop}px` : "";
      dialog.style.height = typing ? `${view.height}px` : "";
      document.body.toggleAttribute("data-typing", typing);
      if (!typing || event.type !== "resize") return;
      const list = dialog.querySelector("[data-conversation]");
      if (list) list.scrollTop = list.scrollHeight;
      else document.activeElement?.scrollIntoView({ block: "nearest" });
    };
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      document.body.removeAttribute("data-typing");
      root.style.overflow = previous;
      // Le clavier a pu faire défiler la page : elle revient où le visiteur l'avait laissée.
      if (window.location.pathname === pathname)
        window.scrollTo({ top: scrollY, behavior: "instant" });
      clearToolbarColour();
    };
  }, [windowRef]);
  return { closing, close: () => (keyboardIsOpen() ? setClosing(true) : onClose()) };
}
