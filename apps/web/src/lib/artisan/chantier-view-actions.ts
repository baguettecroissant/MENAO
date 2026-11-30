"use server";

import { loadChantierView, type ChantierView } from "./chantier-view";
import { requireProSpace } from "./space";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Relecture de la fiche d'un chantier en arrière-plan (mode appli, ADR 0410) : retour sur
 * l'onglet, changement en direct. Mêmes droits que la page (RLS, place dans l'équipe).
 */
export async function refreshChantierView(id: string): Promise<ChantierView> {
  if (!UUID.test(id)) return { kind: "absent" };
  const { supabase, teamPosition } = await requireProSpace();
  return loadChantierView(supabase, teamPosition, id);
}
