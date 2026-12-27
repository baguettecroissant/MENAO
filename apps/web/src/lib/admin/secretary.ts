import "server-only";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const n = z.number().int().nonnegative();

/**
 * Suivi des pilotes de la secrétaire (F-278, ADR 0474), lu par `admin_secretary_pilots` :
 * compteurs et états seulement, ni numéro, ni nom d'appelant, ni résumé (règle 11).
 */
const pilotSchema = z.object({
  artisan_id: z.string(),
  entreprise: z.string().nullable(),
  ligne_branchee: z.boolean(),
  mode_renvoi: z.enum(["sans_reponse", "toujours"]).nullable(),
  verifiee_le: z.string().nullable(),
  en_pause: z.boolean(),
  appels_7j: n,
  appels_30j: n,
  issues: z.object({
    urgent: n,
    rendez_vous: n,
    message: n,
    demarchage: n,
    // Appels non pris (F-423) : absents tant que la base ne les compte pas.
    manque: n.default(0),
    sans_suite: n,
  }),
  transferts_aboutis: n,
  transferts_echec: n,
  sms_envoyes_mois: n,
  sms_echec_mois: n,
  demarchages_30j: n,
  secondes_mois: n,
});
export type SecretaryPilot = z.infer<typeof pilotSchema>;

export type SecretaryPilotsTotals = {
  pilots: number;
  connected: number;
  calls7: number;
  calls30: number;
  transfersOk: number;
  transfersFailed: number;
  smsSent: number;
  smsFailed: number;
  seconds: number;
};

export function secretaryPilotsTotals(pilots: readonly SecretaryPilot[]): SecretaryPilotsTotals {
  return pilots.reduce<SecretaryPilotsTotals>(
    (acc, p) => ({
      pilots: acc.pilots + 1,
      connected: acc.connected + (p.ligne_branchee ? 1 : 0),
      calls7: acc.calls7 + p.appels_7j,
      calls30: acc.calls30 + p.appels_30j,
      transfersOk: acc.transfersOk + p.transferts_aboutis,
      transfersFailed: acc.transfersFailed + p.transferts_echec,
      smsSent: acc.smsSent + p.sms_envoyes_mois,
      smsFailed: acc.smsFailed + p.sms_echec_mois,
      seconds: acc.seconds + p.secondes_mois,
    }),
    {
      pilots: 0,
      connected: 0,
      calls7: 0,
      calls30: 0,
      transfersOk: 0,
      transfersFailed: 0,
      smsSent: 0,
      smsFailed: 0,
      seconds: 0,
    },
  );
}

/** Pilotes de la secrétaire ; null si la lecture échoue. */
export async function getSecretaryPilots(supabase: Client): Promise<SecretaryPilot[] | null> {
  const { data } = await supabase.rpc("admin_secretary_pilots");
  const parsed = z.array(pilotSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
