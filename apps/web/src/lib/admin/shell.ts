import "server-only";
import type { TeamAccess } from "@menao/core";
import type { Badges } from "@/components/app-shell/nav-config";
import { avatarUrl } from "@/lib/chantier/storage";
import type { ShellAccount } from "@/lib/client/shell";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Coque de l'administration (ADR 0035, 0640) : compte, droits, et le nombre d'éléments à traiter par
 * ce membre, promesse envoyée après la page.
 */
export async function getAdminShell(
  supabase: Client,
  userId: string,
  { role, rights }: TeamAccess,
): Promise<{ account: ShellAccount; badges: Promise<Badges> }> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_path")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    account: {
      firstName: profile?.first_name ?? null,
      lastName: profile?.last_name ?? null,
      avatarUrl: avatarUrl(supabase, profile?.avatar_path),
      role,
      access: { role, rights },
    },
    badges: Promise.resolve(supabase.rpc("team_task_count")).then(
      ({ data }) => ({ tasks: data ?? 0 }),
      () => ({}),
    ),
  };
}
