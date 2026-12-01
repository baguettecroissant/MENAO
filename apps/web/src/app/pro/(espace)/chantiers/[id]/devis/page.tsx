import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fr } from "@/i18n/fr";
import { quoteEditorKey } from "@/lib/artisan/quote-editor-queries";
import { loadQuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${fr.pro.quote.title} — MENAO` };

/**
 * Création du devis (F-19), maquettes « Vue d'une génération de devis ». Affichée par le
 * navigateur (`QuoteEditorScreen`, ADR 0411, 0415) : la page envoie l'éditeur au cache.
 */
export default async function QuotePage({ params }: PageProps<"/pro/chantiers/[id]/devis">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  return (
    <Seed
      queryKey={quoteEditorKey(id)}
      seed={loadQuoteEditorView(supabase, artisanId, teamPosition === "patron", id)}
    />
  );
}
