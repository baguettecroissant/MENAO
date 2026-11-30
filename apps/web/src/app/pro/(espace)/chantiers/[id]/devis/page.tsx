import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuoteEditorApp } from "@/components/pro/app/quote-editor-app";
import { fr } from "@/i18n/fr";
import { loadQuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { requireTeamPermission } from "@/lib/artisan/space";

const t = fr.pro.quote;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Création du devis (F-19), maquettes « Vue d'une génération de devis ». Mode appli (ADR 0411) :
 * la page n'attend pas l'éditeur, envoyé ensuite au cache du navigateur.
 */
export default async function QuotePage({ params }: PageProps<"/pro/chantiers/[id]/devis">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  return (
    <QuoteEditorApp
      id={id}
      seed={loadQuoteEditorView(supabase, artisanId, teamPosition === "patron", id)}
    />
  );
}
