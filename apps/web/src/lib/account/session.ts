import { isCommercialDemoAccount, isTeam, roleFromAppMetadata } from "@menao/core";
import { redirect } from "next/navigation";
import { requireTeam } from "@/lib/admin/guard";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/**
 * Compte connecté pour « Mon compte » (ADR 0039) : particulier ou artisan. Une session anonyme
 * (recherche en cours) n'a pas de compte ; l'équipe MENAO gère le sien depuis le back-office, et
 * l'export de ses données porterait sur toute la base (droits de lecture de l'équipe).
 *
 * `direction` : ouvre aussi la page à un membre de la direction qui a un espace terrain (F-516),
 * pour son nom, son téléphone et sa photo. Adresse, mot de passe, export et suppression restent
 * fermés : ils concernent son accès à l'administration.
 */
export async function requireAccount(
  next = "/compte",
  { direction = false }: { direction?: boolean } = {},
) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous || !user.email) {
    redirect(`/connexion?next=${encodeURIComponent(next)}` as AnyRoute);
  }
  const role = roleFromAppMetadata(user.app_metadata);
  if (isTeam(role)) {
    if (role !== "admin" || !direction) redirect("/admin");
    await requireTeam();
    const { data: field } = await supabase
      .from("commercials")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "actif")
      .maybeSingle();
    if (!field) redirect("/admin");
  }
  // Compte de démonstration partagé en formation (ADR 0544) : son adresse et son mot de passe se
  // changent dans l'administration seulement.
  if (isCommercialDemoAccount(user.app_metadata)) redirect("/commercial/journee");
  return { supabase, user, email: user.email, role };
}
