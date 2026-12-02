import "server-only";
import { AD_CAMPAIGN_STATUSES, type TowerInput } from "@menao/core";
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

/**
 * Chiffres de la tour de contrôle pour un mois (le mois en cours par défaut), tels que le cœur
 * les attend (`buildTower`). Null si la fonction est indisponible (rôle ou migration).
 */
export async function getControlTower(
  supabase: Client,
  month: string | null = null,
): Promise<TowerInput | null> {
  const { data, error } = await supabase.rpc("admin_control_tower", {
    ...(month ? { p_month: month } : {}),
  });
  if (error) return null;
  const parsed = towerSchema.safeParse(data);
  if (!parsed.success) return null;
  const d = parsed.data;
  return {
    month: d.mois,
    today: d.aujourdhui,
    defaultTarget: d.objectif_defaut,
    spendCap: d.plafond,
    requestCost: d.cout_reference,
    priority: d.priorite,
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
      days: c.jours.map((j) => ({ day: j.jour, spend: j.depense, clicks: j.clics })),
      totalSpend: c.depense_totale,
      projects: c.projets,
    })),
  };
}
