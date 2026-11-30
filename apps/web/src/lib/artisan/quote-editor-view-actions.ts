"use server";

import { loadQuoteEditorView, type QuoteEditorView } from "./quote-editor-view";
import { requireTeamPermission } from "./space";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Lecture de l'éditeur de devis en arrière-plan (mode appli, ADR 0411) : préchargement depuis la
 * fiche du chantier. Mêmes droits que la page (argent, RLS).
 */
export async function refreshQuoteEditorView(id: string): Promise<QuoteEditorView> {
  if (!UUID.test(id)) return { kind: "absent" };
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  return loadQuoteEditorView(supabase, artisanId, teamPosition === "patron", id);
}
