import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { loadQuotePreviewView } from "@/lib/artisan/fiche-views";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.quote.preview.title} — MENAO` };

/**
 * Aperçu du devis (F-19, F-20). Affiché par le navigateur (`QuotePreviewScreen`, ADR 0416) : la
 * page vérifie l'accès et envoie l'aperçu au cache.
 */
export default async function QuotePreviewPage({
  params,
}: PageProps<"/pro/chantiers/[id]/devis/apercu">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireTeamPermission("money");
  return <Seed queryKey={ficheKey("devis-apercu", id)} seed={loadQuotePreviewView(supabase, id)} />;
}
