import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env.ts";

export function adminClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

export function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Compte de démonstration des commerciaux (F-478, ADR 0639) : `app_metadata.demo_vente`, posé par
 * l'équipe. Aucun envoi réel ni appel facturé vers l'extérieur depuis ces comptes.
 */
export function isSalesDemo(
  user: { app_metadata?: Record<string, unknown> | null } | null | undefined,
): boolean {
  return user?.app_metadata?.demo_vente === true;
}

export type ArtisanRow = {
  id: string;
  status: string;
  raison_sociale: string | null;
  stripe_customer_id: string | null;
};

/** Utilisateur connecté (jeton vérifié auprès de Supabase Auth) et sa fiche artisan. */
export async function currentArtisan(req: Request, admin: SupabaseClient) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  if (!data?.user) return null;
  const { data: artisan } = await admin
    .from("artisans")
    .select("id, status, raison_sociale, stripe_customer_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  return artisan ? { user: data.user, artisan: artisan as ArtisanRow } : null;
}

/**
 * Fiche de l'entreprise d'un compte (F-89, ADR 0240) : la sienne (patron) ou celle dont il est
 * membre actif. Pour les fonctions ouvertes à l'équipe ; celles du patron (abonnement, Stripe,
 * dossier) gardent la recherche par titulaire. `managers` (ADR 0241) : patron et chef d'équipe
 * seulement (secrétaire), jamais un ouvrier. `owner` (ADR 0466) : le patron seul, pour l'argent
 * (devis, dépenses).
 */
export async function teamArtisanId(
  admin: SupabaseClient,
  userId: string,
  options: { managers?: boolean; owner?: boolean } = {},
): Promise<string | null> {
  const { data: own } = await admin
    .from("artisans")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (own) return own.id as string;
  if (options.owner) return null;
  const { data: member } = await admin
    .from("artisan_members")
    .select("artisan_id, role")
    .eq("user_id", userId)
    .is("suspended_at", null)
    .maybeSingle();
  if (!member || (options.managers && member.role !== "chef")) return null;
  return member.artisan_id as string;
}
