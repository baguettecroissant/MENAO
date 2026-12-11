import { SECRETARY_CALL_COLUMNS, secretaryVoice } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  const [{ data: call }, { data: settings }] = await Promise.all([
    supabase
      .from("secretary_calls")
      .select(`${SECRETARY_CALL_COLUMNS}, details, transcript`)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("secretary_settings").select("voice").eq("artisan_id", artisanId).maybeSingle(),
  ]);
  if (!call) notFound();
  return (
    <SecretaryCallSheet
      call={call}
      voice={secretaryVoice(settings?.voice)}
      artisanId={artisanId}
      company={company ?? ""}
    />
  );
}
