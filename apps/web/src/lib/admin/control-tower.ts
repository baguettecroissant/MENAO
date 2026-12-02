import "server-only";
import {
  AD_CAMPAIGN_STATUSES,
  AD_SYNC_STATUSES,
  type AdSyncStatus,
  type TowerInput,
} from "@menao/core";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const n = z.number().int().nonnegative();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Réponse de admin_control_tower (F-221, ADR 0420). */
const towerSchema = z.object({
  mois: isoDate,
  aujourdhui: isoDate,
  objectif_defaut: n,
  plafond: n,
  cout_reference: n,
  priorite: z.boolean(),
  rayon_local: n.optional(),
  metiers: z.array(z.object({ code: z.string(), label: z.string() })),
  artisans: z.array(
    z.object({
      id: z.string(),
      nom: z.string(),
      code_postal: z.string().nullable(),
      ville: z.string().nullable(),
      metiers: z.array(z.string()),
      valide_le: isoDate,
      objectif: n,
      essai: z.boolean(),
      essai_fin: isoDate.nullable(),
      en_pause: z.boolean(),
      absent: z.boolean(),
      visible: z.boolean(),
      recues: z.record(z.string(), n),
      directes: n,
      recues_30j: n,
      derniere: isoDate.nullable(),
      // Zone d'intervention (ADR 0425) : absente d'une réponse antérieure à la migration.
      zone: z
        .object({
          mode: z.string().nullable(),
          rayon_km: n.nullable(),
          lat: z.number().nullable(),
          lng: z.number().nullable(),
          communes: z.array(z.string()),
          departements: z.array(z.string()),
          regions: z.array(z.string()),
        })
        .nullish(),
    }),
  ),
  demandes: z.array(
    z.object({
      jour: isoDate,
      metier: z.string().nullable(),
      code_postal: z.string().nullable(),
      campagne: z.string().nullable(),
      n,
      artisans: n,
    }),
  ),
  campagnes: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      nom: z.string(),
      canal: z.string(),
      metier: z.string(),
      secteur: n,
      budget_jour: n,
      statut: z.enum(AD_CAMPAIGN_STATUSES),
      lien: z.string().nullable(),
      notes: z.string().nullable(),
      cree_le: isoDate,
      jours: z.array(z.object({ jour: isoDate, depense: n, clics: n.nullable() })),
      depense_totale: n,
      projets: n,
    }),
  ),
});

/** État du relevé automatique des dépenses chez Meta (F-225, ADR 0424). */
export type TowerSync = {
  status: AdSyncStatus;
  /** Code court du dernier échec (« meta:190 »). */
  error: string | null;
  /** Dernière tentative et dernier relevé réussi (dates ISO). */
  attemptedAt: string;
  syncedAt: string | null;
  /** Campagnes rattachées et jours enregistrés au dernier relevé réussi. */
  campaigns: number;
  days: number;
  /** Campagnes de Meta sans campagne dans la tour. */
  unlinked: { id: string; name: string }[];
};

const syncSchema = z.object({
  statut: z.enum(AD_SYNC_STATUSES),
  erreur: z.string().nullable(),
  tente_le: z.string(),
  releve_le: z.string().nullable(),
  campagnes: n,
  jours: n,
  non_reliees: z
    .array(z.object({ id: z.string(), nom: z.string() }))
    .catch([])
    .default([]),
});

/** État du relevé Meta ; null tant qu'aucun relevé n'a été tenté. */
async function getAdSync(supabase: Client): Promise<TowerSync | null> {
  const { data } = await supabase
    .from("ad_sync_state")
    .select("statut, erreur, tente_le, releve_le, campagnes, jours, non_reliees")
    .eq("regie", "meta")
    .maybeSingle();
  const parsed = syncSchema.safeParse(data);
  if (!parsed.success) return null;
  const d = parsed.data;
  return {
    status: d.statut,
    error: d.erreur,
    attemptedAt: d.tente_le,
    syncedAt: d.releve_le,
    campaigns: d.campagnes,
    days: d.jours,
    unlinked: d.non_reliees.map((c) => ({ id: c.id, name: c.nom })),
  };
}

/** Chiffres de la tour pour un mois, tels que le cœur les attend (`buildTower`). */
export async function getControlTower(
  supabase: Client,
  month: string | null = null,
): Promise<TowerInput | null> {
  return (await readControlTower(supabase, month))?.input ?? null;
}

/**
 * Chiffres de la tour de contrôle pour un mois (le mois en cours par défaut) et état du relevé
 * Meta. Une campagne rattachée à Meta est relevée automatiquement tant que le relevé réussit.
 * Null si la fonction est indisponible (rôle ou migration).
 */
export async function readControlTower(
  supabase: Client,
  month: string | null = null,
): Promise<{ input: TowerInput; sync: TowerSync | null } | null> {
  const [{ data, error }, { data: linked }, sync] = await Promise.all([
    supabase.rpc("admin_control_tower", { ...(month ? { p_month: month } : {}) }),
    supabase.from("ad_campaigns").select("id, regie_id").not("regie_id", "is", null),
    getAdSync(supabase),
  ]);
  if (error) return null;
  const parsed = towerSchema.safeParse(data);
  if (!parsed.success) return null;
  const d = parsed.data;
  const externalIds = new Map((linked ?? []).map((c) => [c.id, c.regie_id]));
  const auto = sync?.status === "ok";
  const input: TowerInput = {
    month: d.mois,
    today: d.aujourdhui,
    defaultTarget: d.objectif_defaut,
    spendCap: d.plafond,
    requestCost: d.cout_reference,
    priority: d.priorite,
    localRadiusKm: d.rayon_local,
    trades: d.metiers,
    artisans: d.artisans.map((a) => ({
      id: a.id,
      name: a.nom,
      postalCode: a.code_postal,
      city: a.ville,
      trades: a.metiers,
      validatedOn: a.valide_le,
      target: a.objectif,
      trial: a.essai,
      trialEnd: a.essai_fin,
      paused: a.en_pause,
      absent: a.absent,
      visible: a.visible,
      received: a.recues,
      direct: a.directes,
      received30: a.recues_30j,
      last: a.derniere,
      zone: a.zone?.mode
        ? {
            mode: a.zone.mode,
            radiusKm: a.zone.rayon_km,
            lat: a.zone.lat,
            lng: a.zone.lng,
            communes: a.zone.communes,
            departements: a.zone.departements,
            regions: a.zone.regions,
          }
        : null,
    })),
    requests: d.demandes.map((r) => ({
      day: r.jour,
      trade: r.metier,
      postalCode: r.code_postal,
      campaign: r.campagne,
      count: r.n,
      artisans: r.artisans,
    })),
    campaigns: d.campagnes.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.nom,
      channel: c.canal,
      trade: c.metier,
      sector: c.secteur,
      dailyBudget: c.budget_jour,
      status: c.statut,
      link: c.lien,
      notes: c.notes,
      createdOn: c.cree_le,
      externalId: externalIds.get(c.id) ?? null,
      auto: auto && externalIds.has(c.id),
      days: c.jours.map((j) => ({ day: j.jour, spend: j.depense, clicks: j.clics })),
      totalSpend: c.depense_totale,
      projects: c.projets,
    })),
  };
  return { input, sync };
}
