import type { Answer, Drawing } from "./worker";

export type { Drawing } from "./worker";

/** Au-delà, le dessin est tenu pour illisible. */
const TIMEOUT_MS = 90_000;

/** Plan d'architecte au format AutoCAD (DWG ou DXF). */
export const isDrawing = (file: { name: string }) => /\.(dwg|dxf)$/i.test(file.name);

/**
 * Lit un DWG ou un DXF dans le navigateur (F-385, ADR 0554), à l'écart de la page : le fichier de
 * l'architecte n'est pas envoyé, seul le PDF qui en est tiré l'est. Le lecteur n'est chargé qu'au
 * premier dessin déposé.
 */
export async function readDrawing(file: File): Promise<Answer> {
  const bytes = await file.arrayBuffer();
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  return new Promise<Answer>((resolve) => {
    const finish = (answer: Answer) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(answer);
    };
    const failed = () => finish({ ok: false, code: "unreadable" });
    const timer = setTimeout(failed, TIMEOUT_MS);
    worker.addEventListener("message", ({ data }: MessageEvent<Answer>) => finish(data));
    worker.addEventListener("error", failed);
    worker.postMessage({ bytes, name: file.name }, [bytes]);
  });
}

/** PDF tiré du dessin, prêt pour l'envoi. */
export const drawingPdf = (file: File, drawing: Drawing) =>
  new File([drawing.pdf], `${file.name}.pdf`, { type: "application/pdf" });
