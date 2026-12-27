import { SECRETARY_CALL_COLUMNS, parseSecretaryRelay, secretaryVoice } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mustRead } from "@/lib/supabase/must-read";
import { SecretaryCallSheet } from "@/components/pro/secretary-call-sheet";
import { fr } from "@/i18n/fr";
import { callPeople, secretaryExtras, withVisitChanges } from "@/lib/artisan/secretary-people";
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
  const { supabase, artisanId, company, teamPosition } = await requireTeamPermission("secretary");
  const [call, { data: settings }, extras] = await Promise.all([
    mustRead(() =>
      supabase
        .from("secretary_calls")
        .select(`${SECRETARY_CALL_COLUMNS}, call_id, details, transcript`)
        .eq("id", id)
        .maybeSingle(),
    ),
    supabase
      .from("secretary_settings")
      .select("voice, visit_minutes")
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    secretaryExtras(supabase, artisanId),
  ]);
  if (!call) notFound();
  // Transfert d'urgence et SMS de la secrétaire (F-277, ADR 0473).
  const [{ data: relay }, { callers, links }, [shown]] = await Promise.all([
    supabase.rpc("secretary_call_relay", { p_call_id: call.call_id }),
    callPeople(supabase, [call]),
    withVisitChanges(supabase, [call]),
  ]);
  return (
    <SecretaryCallSheet
      call={shown ?? call}
      voice={secretaryVoice(settings?.voice)}
      caller={call.caller_phone ? callers[call.caller_phone] : undefined}
      link={links[call.id]}
      context={{
        company: company ?? "",
        base: "/pro",
        patron: teamPosition === "patron",
        visitMinutes: settings?.visit_minutes ?? 60,
        canBook: extras !== null,
      }}
      relay={parseSecretaryRelay(relay)}
    />
  );
}
