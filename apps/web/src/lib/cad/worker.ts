import { CadError, type CadErrorCode, cadToPdf } from "@menao/cad";

export type Drawing = {
  pdf: Uint8Array<ArrayBuffer>;
  pages: number;
  /** Pièces mesurées dans le dessin. */
  rooms: number;
  /** Fichiers liés absents du dessin. */
  missing: string[];
};
export type Answer = { ok: true; drawing: Drawing } | { ok: false; code: CadErrorCode };

/** Convertit un dessin ; un défaut inattendu revient comme un fichier illisible. */
function convert(bytes: ArrayBuffer, name: string): Answer {
  try {
    const { pdf, pages, rooms, missing } = cadToPdf(new Uint8Array(bytes), name);
    return { ok: true, drawing: { pdf: new Uint8Array(pdf), pages, rooms, missing } };
  } catch (error) {
    return { ok: false, code: error instanceof CadError ? error.code : "unreadable" };
  }
}

const scope = self as unknown as Worker;
scope.addEventListener(
  "message",
  ({ data }: MessageEvent<{ bytes: ArrayBuffer; name: string }>) => {
    const answer = convert(data.bytes, data.name);
    scope.postMessage(answer, answer.ok ? [answer.drawing.pdf.buffer] : []);
  },
);
