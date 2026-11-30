"use server";

import { loadLibraryPageView, type LibraryPageView } from "./library-page-view";
import { requireTeamPermission } from "./space";

/**
 * Relecture de la Bibliothèque en arrière-plan (mode appli, ADR 0412) : retour sur l'onglet.
 * Mêmes droits que la page (argent, RLS).
 */
export async function refreshLibraryPageView(): Promise<LibraryPageView> {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return loadLibraryPageView(supabase, artisanId);
}
