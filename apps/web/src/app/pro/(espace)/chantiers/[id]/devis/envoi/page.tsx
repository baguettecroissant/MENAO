import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadQuoteSendView } from "@/lib/artisan/fiche-views";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.quote.send.title} — MENAO` };

/**
 * « Envoi du devis » (F-21). Affiché par le navigateur (`QuoteSendScreen`, ADR 0416) : la page
 * vérifie l'accès et envoie l'étape au cache.
 */
export default async function QuoteSendPage({
  params,
}: PageProps<"/pro/chantiers/[id]/devis/envoi">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId } = await requireTeamPermission("money");
  return (
    <Seed
      queryKey={ficheKey("devis-envoi", id)}
      seed={loadQuoteSendView(supabase, artisanId, id)}
    />
  );
}
