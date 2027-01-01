import "server-only";
import type { ArtisanActivity, ArtisanAttention } from "@menao/core";
import type { CommercialLoader, CommercialParam, CommercialSpace } from "./types";

/**
 * Vues « Mes artisans » et fiche d'un artisan de l'espace commercial (F-325, ADR 0511). La base
 * ne renvoie que les artisans rattachés au conseiller ; l'activité y est déjà réduite à des repères.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ArtisanRow = {
  id: string;
  nom: string;
  metier: string | null;
  commune: string | null;
  status: string;
  visible: boolean;
  plan_code: string | null;
  sub_status: string | null;
  trial_end: string | null;
  first_paid_at: string | null;
  attention: ArtisanAttention | null;
  signed_up_at: string;
  phone: string | null;
};

async function loadArtisans(space: CommercialSpace) {
  if (!space.active) return { kind: "suspended" as const, rows: [] as ArtisanRow[] };
  const [{ data }, { data: phones }] = await Promise.all([
    space.supabase.rpc("commercial_my_artisans"),
    space.supabase.rpc("commercial_phones"),
  ]);
  const phoneOf = new Map((phones ?? []).map((p) => [p.id, p.phone]));
  return {
    kind: "list" as const,
    rows: (data ?? []).map((row) => ({
      ...row,
      phone: phoneOf.get(row.id) ?? null,
    })) as ArtisanRow[],
  };
}

export type ArtisanBonus = {
  kind: string;
  amount_cents: number;
  status: string;
  validate_after: string | null;
  paid_at: string | null;
};

export type ArtisanHistory = { at: string; kind: string; text: string | null };

export type ArtisanFiche = {
  id: string;
  nom: string;
  raison_sociale: string;
  siret: string;
  metier: string | null;
  commune: string | null;
  code_postal: string | null;
  status: string;
  visible: boolean;
  missing: string[];
  attention: ArtisanAttention | null;
  slug: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  zone: { label: string; radius_km: number | null } | null;
  creation_year: number | null;
  prospect_id: string | null;
  subscription: {
    plan_code: string;
    status: string;
    trial_end: string | null;
    first_paid_at: string | null;
    cancel_at: string | null;
  } | null;
  activity: ArtisanActivity;
  journey: Record<string, string | null>;
  bonuses: ArtisanBonus[];
  history: ArtisanHistory[];
  notes: string | null;
};

async function loadArtisan(space: CommercialSpace, id: string | undefined) {
  if (!space.active) return { kind: "suspended" as const };
  if (!id || !UUID.test(id)) return { kind: "absent" as const };
  const { data } = await space.supabase.rpc("commercial_artisan", { p_id: id });
  if (!data) return { kind: "absent" as const };
  return {
    kind: "fiche" as const,
    fiche: data as unknown as ArtisanFiche,
    now: new Date().toISOString(),
  };
}

/** Vues du groupe « artisans » de l'espace commercial. */
export const artisansLoaders = {
  artisans: loadArtisans,
  artisan: loadArtisan,
} satisfies Record<string, CommercialLoader>;

export const artisansParams: Partial<Record<keyof typeof artisansLoaders, CommercialParam>> = {
  artisan: "id",
};
