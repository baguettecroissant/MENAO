import { decode, download, type Pixels, type Wanted } from "./decode";
import type { Answer, Ask } from "./worker";

export type { Pixels } from "./decode";
export type Reader = {
  read: (url: string, wanted?: Wanted) => Promise<Pixels>;
  /** Plus rien à lire : tout ce qu'il occupait est rendu. */
  close: () => void;
};

/**
 * Prépare les images des décors à l'écart de la page (F-375), dans un programme de fond, et les rend
 * en octets. Safari envoie ainsi une image à la carte graphique quatorze fois plus vite (1,4 ms au
 * lieu de 19 pour une planche de la ville), et la page n'en garde rien : les images décodées
 * restaient en mémoire, 200 Mo sur un téléphone, jusqu'à ce que l'iPhone arrête le décor.
 */
export function openReader(): Reader {
  const waiting = new Map<number, (pixels: Pixels | null) => void>();
  let worker: Worker | null = null;
  let count = 0;
  let closed = false;
  const giveUp = () => {
    worker?.terminate();
    worker = null;
    for (const answer of waiting.values()) answer(null);
    waiting.clear();
  };
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.addEventListener("message", ({ data: { id, pixels } }: MessageEvent<Answer>) => {
        waiting.get(id)?.(pixels);
        waiting.delete(id);
      });
      worker.addEventListener("error", giveUp);
    } catch {
      worker = null;
    }
  }

  return {
    async read(url, wanted = {}) {
      const away =
        worker &&
        (await new Promise<Pixels | null>((resolve) => {
          const id = count++;
          waiting.set(id, resolve);
          worker!.postMessage({ id, url, wanted } satisfies Ask);
        }));
      if (closed) throw new Error("fermé");
      // Navigateur plus ancien : la même chose, sur la page.
      return away || decode(document.createElement("canvas"), await download(url), wanted);
    },
    close() {
      closed = true;
      giveUp();
    },
  };
}
