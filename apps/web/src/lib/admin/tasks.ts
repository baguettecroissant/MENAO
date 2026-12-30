import "server-only";
import { TASK_FAMILIES, TASK_KINDS, byUrgency } from "@menao/core";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import type { TeamTask } from "./task-text";

type Client = Awaited<ReturnType<typeof createClient>>;

const text = z.string().nullish();
const taskSchema = z
  .object({
    kind: z.enum(TASK_KINDS),
    id: z.string(),
    family: z.enum(TASK_FAMILIES),
    who: z.string().nullable(),
    place: z.string().nullable(),
    amount_cents: z.number().nullable(),
    received_at: z.string(),
    due_at: z.string().nullable(),
    owner: z.string().nullable(),
    mine: z.boolean(),
    data: z.object({
      type: text,
      objet: text,
      chantier: text,
      chantier_id: text,
      metier: text,
      artisan_id: text,
      partenaire_id: text,
      etape: text,
      document: text,
      date_fin: text,
      formule: text,
      motif: text,
      artisans: z.number().nullish(),
      score: z.number().nullish(),
      nombre: z.number().nullish(),
    }),
  })
  .transform((row): TeamTask => ({
    kind: row.kind,
    id: row.id,
    family: row.family,
    who: row.who,
    place: row.place,
    amountCents: row.amount_cents,
    receivedAt: row.received_at,
    dueAt: row.due_at,
    owner: row.owner,
    mine: row.mine,
    data: row.data,
  }));

/**
 * « À traiter » (F-479, ADR 0640) : ce que ce membre peut faire, le plus pressé en haut. Null si la
 * lecture échoue : l'écran le dit, plutôt que d'annoncer que tout est fait.
 */
export async function getTeamTasks(supabase: Client): Promise<TeamTask[] | null> {
  const { data, error } = await supabase.rpc("team_tasks");
  if (error || !Array.isArray(data)) return null;
  // Une ligne d'une forme inconnue n'empêche pas de voir les autres.
  return data
    .flatMap((row) => {
      const parsed = taskSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .sort(byUrgency);
}
