import { DEFAULT_REQUESTS_OPENING, parseRequestsOpening, type RequestsOpening } from "@menao/core";
import { supabase } from "./supabase";
import { useFocusData } from "./use-focus-data";

/**
 * Ouverture des demandes de devis (lot 117, F-309, ADR 0501) : une seule date, réglée par l'équipe
 * et vérifiée par la base (`requests_opening`), lue comme sur le site. Valeur prudente (fermé, à
 * la date annoncée) si la base ne répond pas.
 */
export async function loadRequestsOpening(): Promise<RequestsOpening> {
  const { data, error } = await supabase.rpc("requests_opening");
  return error ? DEFAULT_REQUESTS_OPENING : parseRequestsOpening(data);
}

/**
 * Ouverture des demandes pour un écran : relue à chaque retour sur l'écran, partagée par tous les
 * écrans le temps de la session (screen-cache). Fermé tant que rien n'est chargé (`loaded` faux).
 */
export function useRequestsOpening(): RequestsOpening & { loaded: boolean } {
  const [opening] = useFocusData(loadRequestsOpening);
  return opening ? { ...opening, loaded: true } : { ...DEFAULT_REQUESTS_OPENING, loaded: false };
}
