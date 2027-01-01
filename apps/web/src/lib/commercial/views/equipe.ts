import "server-only";
import { parisToday, type Scorecard } from "@menao/core";
import { z } from "zod";
import { paceWeekSchema } from "@/lib/commercial/pace";
import { readGuestbook } from "./livre";
import type { CommercialLoader, CommercialSpace } from "./types";

/**
 * Espace du responsable (F-514, ADR 0673). La base ne donne jamais l'agenda ni la position d'un
 * conseiller indépendant : `agenda` est alors nul.
 */
const n = z.number().int().nonnegative();
const line = z.object({
  kind: z.string(),
  name: z.string().nullable(),
  title: z.string().nullable(),
  detail: z.string().nullable(),
  due_on: z.string(),
});
const teamSchema = z.object({
  today: z.string(),
  members: z.array(
    z.object({
      id: z.string(),
      nom: z.string(),
      emploi: z.string(),
      zone: z.array(z.string()),
      phone: z.string().nullable(),
      weeks: z.array(paceWeekSchema),
      funnel: z.object({ met: n, signups: n, validated: n, subscribed: n, trials_done: n }),
      late: z.array(line),
      today: z.array(line),
      agenda: z.array(z.object({ day: z.string(), kind: z.string(), count: n })).nullable(),
    }),
  ),
});
export type TeamLine = z.infer<typeof line>;
export type TeamMember = z.infer<typeof teamSchema>["members"][number] & { funnel: Scorecard };

async function loadTeam(space: CommercialSpace) {
  const now = new Date().toISOString();
  // La démo montre aussi cet espace : ses conseillers sont fictifs.
  if (!space.lead && !space.demo) return { kind: "closed" as const };
  const [team, { data: coverage }, book] = await Promise.all([
    space.supabase.rpc("lead_team"),
    space.supabase.rpc("commercial_coverage"),
    readGuestbook(space),
  ]);
  const parsed = teamSchema.safeParse(team.data);
  if (!parsed.success) return { kind: "error" as const };
  return {
    kind: "ok" as const,
    now,
    today: parsed.data.today || parisToday(),
    members: parsed.data.members as TeamMember[],
    coverage: coverage ?? [],
    words: book.words,
  };
}

export const equipeLoaders = { equipe: loadTeam } satisfies Record<string, CommercialLoader>;
