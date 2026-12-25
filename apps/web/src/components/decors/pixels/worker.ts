import { decode, download, type Pixels, type Wanted } from "./decode";

export type Ask = { id: number; url: string; wanted: Wanted };
export type Answer = { id: number; pixels: Pixels | null };

const canvas = new OffscreenCanvas(1, 1);
/** Téléchargées ensemble, décodées l'une après l'autre : une seule image pleine en mémoire. */
let line: Promise<unknown> = Promise.resolve();

addEventListener("message", ({ data: { id, url, wanted } }: MessageEvent<Ask>) => {
  const answer = (pixels: Pixels | null) =>
    postMessage({ id, pixels } satisfies Answer, {
      transfer: pixels ? [pixels.data.buffer] : [],
    });
  download(url)
    .then((blob) => (line = line.then(() => decode(canvas, blob, wanted)).then(answer)))
    .catch(() => {
      line = Promise.resolve();
      answer(null);
    });
});
