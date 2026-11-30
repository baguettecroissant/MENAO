import type { Metadata } from "next";
import { QuotesApp } from "@/components/pro/app/money-apps";
import { fr } from "@/i18n/fr";
import { fetchQuotes } from "@/lib/artisan/money-data";
import { requireTeamPermission } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.quote.list.title} — MENAO` };

/** Devis de l'artisan (maquettes « Devis – Aucun » et « Devis envoyés »). */
export default async function QuotesPage({ searchParams }: PageProps<"/pro/devis">) {
  const { onglet, envoye } = await searchParams;
  const { supabase, artisanId } = await requireTeamPermission("money");
  // Mode appli (ADR 0409) : la page n'attend pas la liste, envoyée ensuite au navigateur.
  return (
    <QuotesApp
      artisanId={artisanId}
      seed={fetchQuotes(supabase)}
      tab={onglet === "envoyes" ? "envoyes" : "a-envoyer"}
      justSentId={typeof envoye === "string" ? envoye : null}
    />
  );
}
