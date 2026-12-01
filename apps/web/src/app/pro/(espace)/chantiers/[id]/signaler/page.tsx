import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadReportView } from "@/lib/artisan/fiche-views";
import { requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.dispute.reportTitle} — MENAO` };

/**
 * « Signaler un problème lié au chantier » côté artisan (F-42). Affiché par le navigateur
 * (`ReportScreen`, ADR 0416) : la page vérifie l'accès et envoie la fiche au cache.
 */
export default async function ProReportProblemPage({
  params,
}: PageProps<"/pro/chantiers/[id]/signaler">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireProSpace();
  return <Seed queryKey={ficheKey("signalement", id)} seed={loadReportView(supabase, id)} />;
}
