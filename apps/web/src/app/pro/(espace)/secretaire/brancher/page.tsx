import { parseAiAgents, parseSecretaryLine } from "@menao/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SecretaryConnect } from "@/components/pro/secretary-connect";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.secretaryPage.line.connect} — MENAO` };

/**
 * « Brancher ma ligne » (F-275, ADR 0471) : parcours en 3 étapes, vérification, débranchement.
 * Patron et chef d'équipe, formule avec la secrétaire seulement (sinon retour à la rubrique, qui
 * présente la secrétaire « non incluse »). Page rendue par le serveur (hors navigation sans
 * serveur) : elle n'est pas dans le menu.
 */
export default async function SecretaryConnectPage({
  searchParams,
}: PageProps<"/pro/secretaire/brancher">) {
  const { supabase, artisanId } = await requireTeamPermission("secretary");
  const { verifier, debrancher } = await searchParams;
  const [{ data: agents }, { data: line }, { data: claims }] = await Promise.all([
    supabase.rpc("my_ai_agents"),
    supabase.rpc("my_secretary_line"),
    supabase.auth.getClaims(),
  ]);
  if (!parseAiAgents(agents).agents.secretary) redirect("/pro/secretaire");
  const sub = claims?.claims.sub ?? "";
  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("phone").eq("user_id", sub).maybeSingle(),
    supabase.from("secretary_settings").select("voice").eq("artisan_id", artisanId).maybeSingle(),
  ]);
  return (
    <SecretaryConnect
      line={parseSecretaryLine(line)}
      voiceKey={settings?.voice ?? "claire"}
      phone={profile?.phone ?? null}
      start={debrancher === "1" ? "debrancher" : verifier === "1" ? "verifier" : null}
    />
  );
}
