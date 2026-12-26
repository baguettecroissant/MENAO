import { SECRETARY_CALL_COLUMNS, parseSecretaryRelay, secretaryVoice } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mustRead } from "@/lib/supabase/must-read";
import { SecretaryCallSheet } from "@/components/pro/secretary-call-sheet";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.secretaryPage.title} — MENAO` };

/**
 * Fiche d'un appel de la secrétaire (F-276, ADR 0472) : patron et chef d'équipe (RLS de
 * `secretary_calls`). Numéro complet ici, masqué dans la liste.
 */
export default async function SecretaryCallPage({
  params,
}: PageProps<"/pro/secretaire/appels/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId, company } = await requireTeamPermission("secretary");
  const [call, { data: settings }] = await Promise.all([
    mustRead(() =>
      supabase
        .from("secretary_calls")
        .select(`${SECRETARY_CALL_COLUMNS}, call_id, details, transcript`)
        .eq("id", id)
        .maybeSingle(),
    ),
    supabase.from("secretary_settings").select("voice").eq("artisan_id", artisanId).maybeSingle(),
  ]);
  if (!call) notFound();
  // Transfert d'urgence et SMS de la secrétaire (F-277, ADR 0473).
  const { data: relay } = await supabase.rpc("secretary_call_relay", { p_call_id: call.call_id });
  return (
    <SecretaryCallSheet
      call={call}
      voice={secretaryVoice(settings?.voice)}
      artisanId={artisanId}
      company={company ?? ""}
      relay={parseSecretaryRelay(relay)}
    />
  );
}
