import { PRO_KEY } from "./agenda-queries";
import { refreshQuoteEditorView } from "./quote-editor-view-actions";

export const quoteEditorKey = (id: string) => [...PRO_KEY, "devis-editeur", id] as const;

/**
 * Lecture de l'éditeur de devis (ADR 0411), partagée par l'éditeur et par le préchargement depuis
 * la fiche du chantier (sans tirer le code de l'éditeur dans la fiche).
 */
export const quoteEditorQuery = (id: string) => ({
  queryKey: quoteEditorKey(id),
  queryFn: () => refreshQuoteEditorView(id),
});
