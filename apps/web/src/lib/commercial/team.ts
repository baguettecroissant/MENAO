import "server-only";
import { z } from "zod";

/** Défi d'équipe en cours (`commercial_current_challenge`, ADR 0399). */
export const challengeSchema = z.object({
  id: z.string(),
  title: z.string(),
  target: z.number().int().positive(),
  starts_on: z.string(),
  ends_on: z.string(),
  reward: z.string().nullable(),
  ended: z.boolean(),
  done: z.number().int().nonnegative(),
  members: z.array(z.object({ nom: z.string(), me: z.boolean(), valides: z.number().int() })),
});
export type Challenge = z.infer<typeof challengeSchema>;

export function parseChallenge(data: unknown): Challenge | null {
  const parsed = challengeSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
