import { delay, pictured } from "../pro-landing/stills";
import "./still-stack.css";

/** Un temps du récit traversé plus vite que cela ne change pas l'image. */
const PASSING_MS = 90;

/**
 * Images fixes d'un récit (F-375). `poster` est celle du premier temps, déjà dans la page ; les
 * autres arrivent quand on en a besoin, et ne se montrent qu'une fois prêtes.
 */
export function stackStills(poster: HTMLImageElement, source: (k: number) => string) {
  const layers: HTMLImageElement[] = [poster];
  let wanted = 0;
  let shown: number | null = 0;
  let ready: Promise<void> = Promise.resolve();

  const show = (k: number | null) => {
    layers.forEach((layer, i) => {
      // Rien à l'écran : l'image prend sa place sans fondu.
      layer.style.transition = i === k && shown === null ? "none" : "";
      layer.toggleAttribute("data-on", i === k);
    });
    shown = k;
  };

  return {
    /** Temps dont l'image est à l'écran, s'il y en a une. */
    step: () => shown,
    /** Montre l'image du temps `k` ; la promesse est tenue quand elle est à l'écran. */
    look(k: number): Promise<void> {
      const url = k ? source(k) : null;
      if (k === wanted && (!url || layers[k]?.getAttribute("src") === url)) return ready;
      wanted = k;
      const image = layers[k] ?? new Image();
      if (!layers[k]) {
        layers[k] = image;
        image.alt = "";
        image.className = "still";
        image.dataset.step = "";
        poster.closest("[data-stills]")!.append(image);
      }
      if (url) image.src = url;
      ready = Promise.all([pictured(image), delay(shown === null ? 0 : PASSING_MS)]).then(() => {
        if (wanted === k) show(k);
      });
      return ready;
    },
    /** Le décor animé arrive sur l'image du moment : plus aucune autre ne s'allume. */
    keep() {
      wanted = shown ?? -1;
    },
    /** Il est en place : elles rendent leur mémoire. */
    clear() {
      wanted = -1;
      show(null);
      layers.splice(1).forEach((layer) => layer.remove());
    },
  };
}
