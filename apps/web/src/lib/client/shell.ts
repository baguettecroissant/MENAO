import "server-only";
import {
  clientTodos,
  logementProgress,
  roleFromAppMetadata,
  type ChantierStatus,
  type PaymentStatus,
  type Role,
  type TeamAccess,
  type TeamPosition,
} from "@menao/core";
import { cache } from "react";
import { avatarUrl } from "@/lib/chantier/storage";
import { createClient } from "@/lib/supabase/server";

export type ShellAccount = {
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  role: Role;
  /** Espace pro : patron, chef d'équipe ou ouvrier (ADR 0241). */
  teamPosition?: TeamPosition;
  /** Espace pro : logiciel seul et ses options (F-515), sans demandes ni vitrine. */
  software?: { options: string[] } | null;
  /** Espace commercial : conseiller salarié, sans primes ni factures (ADR 0645). */
  employee?: boolean;
  /** Espace commercial : responsable de l'équipe (ADR 0673). */
  lead?: boolean;
  /** Direction : a aussi un espace terrain, avec un lien de l'un à l'autre (F-516, ADR 0675). */
  fieldSpace?: boolean;
  /** Administration : rôle et droits du membre de l'équipe MENAO (ADR 0640). */
  access?: TeamAccess;
};

/** Logement du particulier, en tête de son menu (F-461). */
export type ShellHome = {
  type: string | null;
  floor: number | null;
  street: string | null;
  /** L'adresse commence par un numéro : il est sur la plaque. */
  numbered: boolean;
  done: number;
  total: number;
  /** Nombre de logements (« Mes logements » dès le deuxième, F-477). */
  count: number;
};

/**
 * Compte affiché dans la coque de l'application (ADR 0034, 0035) : nom, photo, rôle, messages non
 * lus et, pour un particulier, le nombre de « À faire maintenant » de l'accueil. null sans compte connecté (les pages redirigent alors vers la connexion). Mis en cache
 * pour la durée de la requête.
 */
export const getShellAccount = cache(
  async (): Promise<{
    userId: string;
    account: ShellAccount;
    unreadMessages: number;
    actions: number;
    home: ShellHome | null;
  } | null> => {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getClaims();
    if (!auth || auth.claims.is_anonymous) return null;
    const role = roleFromAppMetadata(auth.claims.app_metadata);
    const particulier = role === "particulier";
    const [
      { data: profile },
      { data: unread },
      { data: chantiers },
      { data: reviews },
      { data: lifts },
      { data: homes },
      { data: amendments },
      { data: sentQuotes },
      { data: advisor },
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("first_name, last_name, avatar_path")
        .eq("user_id", auth.claims.sub)
        .maybeSingle(),
      supabase.rpc("my_unread_messages"),
      particulier ? supabase.rpc("particulier_chantiers") : Promise.resolve({ data: [] }),
      // Pastille de l'accueil = « À faire maintenant » (check-up particulier, ADR 0454).
      particulier
        ? supabase.from("reviews").select("chantier_id").eq("particulier_id", auth.claims.sub)
        : Promise.resolve({ data: [] }),
      particulier
        ? supabase
            .from("receptions")
            .select("chantier_id")
            .not("lift_signaled_at", "is", null)
            .is("lifted_at", null)
        : Promise.resolve({ data: [] }),
      particulier
        ? supabase
            .from("client_logements")
            .select(
              "usage, adresse, code_postal, type, etage, surface_m2, annee_construction, chauffage",
            )
        : Promise.resolve({ data: [] }),
      particulier
        ? supabase
            .from("quote_amendments")
            .select("chantier_id, total_ttc_cents")
            .eq("status", "envoye")
        : Promise.resolve({ data: [] }),
      // Fin de validité des devis à signer (F-491).
      particulier
        ? supabase.from("quotes").select("chantier_id, valid_until").eq("status", "envoye")
        : Promise.resolve({ data: [] }),
      role === "commercial"
        ? supabase.from("commercials").select("emploi").eq("user_id", auth.claims.sub).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const logement = homes?.find((h) => h.usage === "principale") ?? null;
    const progress = logementProgress(logement);
    const reviewed = new Set((reviews ?? []).map((r) => r.chantier_id));
    const liftSignaled = new Set((lifts ?? []).map((r) => r.chantier_id));
    const toSign = new Map((amendments ?? []).map((a) => [a.chantier_id, a.total_ttc_cents]));
    const validUntil = new Map((sentQuotes ?? []).map((q) => [q.chantier_id, q.valid_until]));
    return {
      userId: auth.claims.sub,
      account: {
        firstName: profile?.first_name ?? null,
        lastName: profile?.last_name ?? null,
        avatarUrl: avatarUrl(supabase, profile?.avatar_path),
        role,
        employee: advisor?.emploi === "salarie",
      },
      home: particulier
        ? {
            type: logement?.type ?? null,
            floor: logement?.etage ?? null,
            street: logement?.adresse?.trim() || null,
            numbered: /^\s*\d{1,4}\s*(bis|ter|quater|[a-d](?=[\s,]|$))?(?=[\s,]|$)/i.test(
              logement?.adresse ?? "",
            ),
            done: progress.done,
            total: progress.total,
            count: homes?.length ?? 0,
          }
        : null,
      unreadMessages: unread ?? 0,
      actions: clientTodos(
        (chantiers ?? []).map((c) => ({
          status: c.status as ChantierStatus,
          quoteId: c.quote_id,
          quoteStatus: c.quote_status,
          quoteValidUntil: validUntil.get(c.chantier_id) ?? null,
          depositCents: c.deposit_cents,
          depositStatus: c.deposit_status as PaymentStatus | null,
          balanceCents: c.balance_cents,
          balanceStatus: c.balance_status as PaymentStatus | null,
          startCents: c.start_payment_cents,
          startStatus: c.start_payment_status as PaymentStatus | null,
          amendmentCents: toSign.get(c.chantier_id) ?? null,
          liftSignaled: liftSignaled.has(c.chantier_id),
          reviewed: reviewed.has(c.chantier_id),
        })),
      ).length,
    };
  },
);
