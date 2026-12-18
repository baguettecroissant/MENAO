/**
 * Raccordement à la facture électronique (lot 120, F-313, ADR 0504) : état lu de la même façon au
 * serveur (premier affichage) et dans le navigateur (cache). Null pour un membre de l'équipe : le
 * bloc, le bandeau d'Argent et la relève à l'ouverture de Dépenses sont pour le responsable seul.
 */
import { parseEInvoiceConnection, type EInvoiceConnectionView } from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { MONEY_KEY } from "./money-data";

export const einvoiceKey = (artisanId: string) =>
  [...MONEY_KEY, "facture-electronique", artisanId] as const;

export async function fetchEInvoiceConnection(
  supabase: AgendaClient,
): Promise<EInvoiceConnectionView | null> {
  const { data, error } = await supabase.rpc("my_einvoice_connection");
  // Lecture impossible : rien plutôt qu'un bloc ou un bandeau à tort.
  return error ? null : parseEInvoiceConnection(data);
}
