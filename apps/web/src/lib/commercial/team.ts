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

/**
 * Contacts chauds à compter sur l'accueil et le terrain (ADR 0452) : ceux que le conseiller a pris
 * et les libres de son secteur. Hors secteur, ils restent dans la liste mais ne sont pas annoncés.
 */
export function hotContactCount(
  rows: readonly { state: string; in_sector: boolean | null }[] | null | undefined,
): number {
  return (rows ?? []).filter(
    (r) => r.state === "a_moi" || (r.in_sector === true && r.state !== "reserve_secteur"),
  ).length;
}
