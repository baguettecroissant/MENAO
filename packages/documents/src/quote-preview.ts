/**
 * Aperçu fidèle du devis (lot 116, F-307, ADR 0499) : le dessin du PDF (drawQuote) est enregistré
 * au lieu d'être écrit, puis affiché en SVG par le site et l'appli. Mêmes positions, mêmes tailles,
 * même découpage du texte (largeurs des polices Helvetica de pdf-lib) : l'aperçu est le PDF.
 */
import { type PreviewLogo, type PreviewPage, recordPages } from "./pdf-recording.ts";
import type { QuotePdfData } from "./quote-model.ts";
import { drawQuote, renderQuotePdf } from "./quote-pdf.ts";

export { renderQuotePdf };
export type { PreviewLogo, PreviewOp, PreviewPage } from "./pdf-recording.ts";

/** Pages du devis telles que le PDF les dessine. */
export const previewQuote = (
  data: QuotePdfData,
  logo: PreviewLogo | null = null,
): Promise<PreviewPage[]> =>
  recordPages((doc, image) => drawQuote(doc, data, { logo: image }), logo);
