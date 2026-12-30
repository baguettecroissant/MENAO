import "server-only";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const n = z.number().int().nonnegative();

/** Chiffres clés de admin_overview (F-58, ADR 0045). */
const overviewSchema = z.object({
  artisans: z.object({
    en_verification: n,
    plus_ancien_dossier: z.string().nullable(),
    valides: n,
    visibles: n,
    suspendus: n,
    inscrits_30j: n,
  }),
  abonnements: z.object({
    actifs: n,
    essais: n,
    impayes: n,
    resilies_30j: n,
    // Revenu et désabonnement (ADR 0051) : facultatifs tant que la migration n'est pas déployée.
    payants: n.default(0),
    mrr_cents: n.default(0),
    en_cours_30j: n.default(0),
    perdus_30j: n.default(0),
  }),
  recherches: z.object({ aujourdhui: n, j30: n, envoyees_30j: n, non_envoyees_7j: n }),
  demandes: z.object({
    aujourdhui: n,
    j7: n,
    j30: n,
    en_attente: n,
    expirent_12h: n,
    acceptees_30j: n,
    refusees_30j: n,
    expirees_30j: n,
  }),
  devis: z.object({ envoyes_30j: n, signes_30j: n, signes_30j_cents: n }),
  chantiers: z.record(z.string(), n),
  paiements: z.object({ payes_30j: n, payes_30j_cents: n, echoues_7j: n }),
  avis: z.object({ publies_30j: n, note_moyenne: z.number().nullable() }),
  tickets: z.object({
    ouverts: n,
    en_retard: n,
    litiges: n,
    // Demandes de suppression (ADR 0048) : facultatif tant que la migration n'est pas déployée.
    suppressions: n.default(0),
    suppression_echeance: z.string().nullable().default(null),
  }),
  documents: z.object({ renouvellements: n, assurances_7j: n }),
  // Notifications Stripe ou DocuSeal en échec (ADR 0051).
  notifications: z.object({ echecs: n }).default({ echecs: 0 }),
});
export type Overview = z.infer<typeof overviewSchema>;

/** Nouveaux artisans (ADR 0160) : premier chantier sous 60 jours, artisans à accompagner. */
const newArtisansSchema = z.object({
  cohorte: n,
  premier_chantier: n,
  a_accompagner: n,
  echeance: z.string().nullable(),
  mois_demarrage: n,
});
export type NewArtisans = z.infer<typeof newArtisansSchema>;

export type ActivityItem = { occurredAt: string; kind: string; details: Record<string, unknown> };

export async function getOverview(supabase: Client): Promise<Overview | null> {
  const { data, error } = await supabase.rpc("admin_overview");
  if (error) return null;
  const parsed = overviewSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function getNewArtisans(supabase: Client): Promise<NewArtisans | null> {
  const { data, error } = await supabase.rpc("admin_new_artisans");
  if (error) return null;
  return newArtisansSchema.safeParse(data).data ?? null;
}

export async function getActivity(
  supabase: Client,
  limit = 10,
  { offset = 0, kinds = null }: { offset?: number; kinds?: readonly string[] | null } = {},
): Promise<ActivityItem[]> {
  const { data } = await supabase.rpc("admin_activity", {
    p_limit: limit,
    p_offset: offset,
    ...(kinds ? { p_kinds: [...kinds] } : {}),
  });
  return (data ?? []).map((row) => ({
    occurredAt: row.occurred_at,
    kind: row.kind,
    details:
      row.details && typeof row.details === "object" && !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : {},
  }));
}

/**
 * Page de l'activité (ADR 0146) : une ligne de plus que la page indique qu'il en reste d'autres,
 * sans compter tout l'historique.
 */
export async function getActivityPage(
  supabase: Client,
  { page, kinds }: { page: number; kinds: readonly string[] | null },
) {
  const items = await getActivity(supabase, ACTIVITY_PAGE_SIZE + 1, {
    offset: (page - 1) * ACTIVITY_PAGE_SIZE,
    kinds,
  });
  return { items: items.slice(0, ACTIVITY_PAGE_SIZE), hasNext: items.length > ACTIVITY_PAGE_SIZE };
}

/** 50 événements par page ; 5 000 au plus en remontant (borne de la base). */
export const ACTIVITY_PAGE_SIZE = 50;
export const ACTIVITY_MAX_PAGES = 100;
