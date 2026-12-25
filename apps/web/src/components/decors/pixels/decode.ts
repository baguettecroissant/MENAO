/** Une image en octets, prête pour la carte graphique : quatre par point, ou un seul. */
export type Pixels = { width: number; height: number; data: Uint8Array<ArrayBuffer> };
export type Wanted = {
  /** Un seul canal : opacité, ombre. */
  gray?: boolean;
  /** Hauteur voulue, si l'image est plus grande. */
  height?: number;
};

export async function download(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  return response.blob();
}

/** Décode une image dans `canvas`, puis en rend les octets, rangée par rangée depuis le haut. */
export async function decode(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  blob: Blob,
  { gray, height = Infinity }: Wanted,
): Promise<Pixels> {
  const image = await createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const h = Math.min(height, image.height);
  const w = Math.round((image.width * h) / image.height);
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true }) as
    OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!g) throw new Error("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, w, h);
  image.close();
  const { data } = g.getImageData(0, 0, w, h);
  canvas.width = canvas.height = 1;
  if (!gray) return { width: w, height: h, data: new Uint8Array(data.buffer) };
  const one = new Uint8Array(w * h);
  for (let i = 0; i < one.length; i++) one[i] = data[i * 4]!;
  return { width: w, height: h, data: one };
}
