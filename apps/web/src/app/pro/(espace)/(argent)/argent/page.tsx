import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import {
  fetchMoneyEnsemble,
  fetchMoneyOverview,
  fetchVatPending,
  moneyEnsembleKey,
  moneyOverviewKey,
  vatPendingKey,
} from "@/lib/artisan/money-data";
import { cashKey, fetchCash } from "@/lib/artisan/cash-data";
import { einvoiceKey, fetchEInvoiceConnection } from "@/lib/artisan/einvoice-data";
import { requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.proLive.money.title} — MENAO` };

/**
 * « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444 ; lot 104, ADR 0447), premier onglet. L'écran
 * est affiché par le navigateur (ADR 0413) ; le serveur vérifie le droit et envoie les données.
 */
export default async function MoneyEnsemblePage() {
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  return (
    <>
      <Seed queryKey={moneyEnsembleKey(artisanId)} seed={fetchMoneyEnsemble(supabase, artisanId)} />
      {/* À encaisser et relances, venus de l'ancien onglet « Suivi » (lot 104, ADR 0447). */}
      <Seed queryKey={moneyOverviewKey} seed={fetchMoneyOverview(supabase)} />
      {/* « Confirmez votre TVA » (lot 118, ADR 0502) : responsable de l'entreprise seulement. */}
      {teamPosition === "patron" && (
        <Seed queryKey={vatPendingKey(artisanId)} seed={fetchVatPending(supabase, artisanId)} />
      )}
      {/* Trésorerie sur trois mois (F-486, ADR 0647) : idem. */}
      {teamPosition === "patron" && <Seed queryKey={cashKey} seed={fetchCash(supabase)} />}
      {/* « Recevez vos factures fournisseurs dans MENAO » (lot 120, ADR 0504) : idem. */}
      {teamPosition === "patron" && (
        <Seed queryKey={einvoiceKey(artisanId)} seed={fetchEInvoiceConnection(supabase)} />
      )}
    </>
  );
}
