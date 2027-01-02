import { z } from "zod";
import type { AgendaClient } from "./agenda-data";

/** Factures d'avant MENAO (F-519) : rangées en PDF, sans numéro MENAO ni calcul. */
const schema = z.object({
  id: z.string(),
  kind: z.enum(["facture", "avoir"]),
  numero: z.string().nullable(),
  issued_on: z.string().nullable(),
  client_id: z.string().nullable(),
  client_name: z.string().nullable(),
  title: z.string().nullable(),
  total_ttc_cents: z.number().nullable(),
});
export type ArchivedInvoice = z.infer<typeof schema>;

export async function fetchArchivedInvoices(supabase: AgendaClient): Promise<ArchivedInvoice[]> {
  const { data, error } = await supabase.rpc("artisan_archived_invoices");
  if (error) throw new Error(error.message);
  return z.array(schema).parse(data ?? []);
}
