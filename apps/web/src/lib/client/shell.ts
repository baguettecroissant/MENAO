import "server-only";
import {
  clientTodos,
  roleFromAppMetadata,
  type ChantierStatus,
  type PaymentStatus,
  type Role,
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
};

/**
 * Compte affiché dans la coque de l'application (ADR 0034, 0035) : nom, photo, rôle, messages non
 * lus et, pour un particulier, le nombre de « À faire maintenant » de l'accueil. null sans compte connecté (les pages redirigent alors vers la connexion). Mis en cache
 * pour la durée de la requête.
 */
export const getShellAccount = cache(
  async (): Promise<{ account: ShellAccount; unreadMessages: number; actions: number } | null> => {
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
    ]);
    const reviewed = new Set((reviews ?? []).map((r) => r.chantier_id));
    const liftSignaled = new Set((lifts ?? []).map((r) => r.chantier_id));
    return {
      account: {
        firstName: profile?.first_name ?? null,
        lastName: profile?.last_name ?? null,
        avatarUrl: avatarUrl(supabase, profile?.avatar_path),
        role,
      },
      unreadMessages: unread ?? 0,
      actions: clientTodos(
        (chantiers ?? []).map((c) => ({
          status: c.status as ChantierStatus,
          quoteId: c.quote_id,
          quoteStatus: c.quote_status,
          depositCents: c.deposit_cents,
          depositStatus: c.deposit_status as PaymentStatus | null,
          balanceCents: c.balance_cents,
          balanceStatus: c.balance_status as PaymentStatus | null,
          startCents: c.start_payment_cents,
          startStatus: c.start_payment_status as PaymentStatus | null,
          liftSignaled: liftSignaled.has(c.chantier_id),
          reviewed: reviewed.has(c.chantier_id),
        })),
      ).length,
    };
  },
);
