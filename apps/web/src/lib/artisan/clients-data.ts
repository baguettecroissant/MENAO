import { parseAiAgents } from "@menao/core";
import { parseCarnetClients, type CarnetClient } from "@menao/validation";
import type { AgendaClient } from "./agenda-data";
import { MONEY_KEY } from "./money-data";

/**
 * Carnet de clients de l'artisan (F-285, ADR 0480) : ses clients saisis à la main et les clients
 * venus par MENAO. Rangé sous Argent : une étape de chantier le relit avec le reste.
 */
export const carnetKey = (artisanId: string) => [...MONEY_KEY, "clients", artisanId] as const;

export type Carnet = { clients: CarnetClient[]; clientsPro: boolean };

export async function fetchCarnet(supabase: AgendaClient): Promise<Carnet> {
  const [{ data, error }, { data: agents }] = await Promise.all([
    supabase.rpc("artisan_clients"),
    supabase.rpc("my_ai_agents"),
  ]);
  if (error) throw new Error(error.message);
  return {
    clients: parseCarnetClients(data),
    clientsPro: parseAiAgents(agents).agents.clientsPro,
  };
}

/** Chantiers d'un client, du plus récent au plus ancien ; la RLS s'en tient à ceux de l'artisan. */
export async function fetchClientChantiers(
  supabase: AgendaClient,
  artisanId: string,
  client: Pick<CarnetClient, "client_id" | "origin">,
) {
  const { data, error } = await supabase
    .from("chantiers")
    .select("id, title, status, ville_nom")
    .eq("artisan_id", artisanId)
    .eq(client.origin === "client" ? "client_id" : "particulier_id", client.client_id)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
