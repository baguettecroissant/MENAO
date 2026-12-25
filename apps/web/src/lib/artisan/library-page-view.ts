import "server-only";
import { formatCoefficient } from "@menao/core";
import type { ComponentProps } from "react";
import type { MenaoLibraryStart } from "@/components/pro/menao-library-start";
import type { createClient } from "@/lib/supabase/server";
import { loadLibrary, loadMenaoTrades, type Library } from "./library";
import { loadInvoicePrices, type InvoicePrices } from "./library-invoices";
import { loadUndoableRaise, type UndoableRaise } from "./library-raise";
import type { MenaoTrade } from "./menao-catalogue";
import { planRights } from "./plan-rights";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Outils de la Bibliothèque compris dans la formule (Premium et Ultimate, ADR 0363). */
export type LibraryRights = { priceUpdates: boolean; catalogImport: boolean };

/**
 * Tout ce qu'affiche la Bibliothèque d'ouvrages (F-141, mode appli, ADR 0412) : premier passage
 * (F-147) ou ouvrages et fournitures. Lu au premier affichage et à chaque relecture. Sert aussi
 * aux outils (hausse, import, prix des factures), qui s'ouvrent ainsi sans autre lecture (ADR 0416).
 */
export type LibraryPageView = (
  | ({
      kind: "start";
      /** Fournitures et réglages, pour créer un ouvrage avant le premier passage. */
      library: Library;
    } & ComponentProps<typeof MenaoLibraryStart>)
  | {
      kind: "library";
      library: Library;
      /** Métiers de la bibliothèque MENAO (F-378), et nom de ceux des ouvrages repris. */
      trades: MenaoTrade[];
      /** Catalogue complet présent dans la base (sinon : première version, copiée d'avance). */
      catalogue: boolean;
      /** Hausse en un geste encore annulable (F-149). */
      raise: UndoableRaise | null;
    }
) & {
  rights: LibraryRights;
  /** Prix d'achat repérés dans les factures lues dans Dépenses (F-149). */
  invoicePrices: InvoicePrices;
};

export async function loadLibraryPageView(
  supabase: Client,
  artisanId: string,
): Promise<LibraryPageView> {
  const [library, agents, { trades, catalogue }] = await Promise.all([
    loadLibrary(supabase),
    planRights(supabase),
    loadMenaoTrades(supabase, artisanId),
  ]);
  const rights = { priceUpdates: agents.priceUpdates, catalogImport: agents.catalogImport };
  // Premier passage (F-147) : bibliothèque MENAO, import ou devis, et les deux réglages.
  if (!library.onboarded) {
    const invoicePrices = await loadInvoicePrices(supabase, library);
    return {
      kind: "start",
      library,
      rights,
      invoicePrices,
      trades: trades.map((tr) => ({ ...tr, count: tr.works })),
      devisCount: library.works.length,
      hourPriceCents: library.settings.hourPriceCents,
      coef: formatCoefficient(library.settings.supplyCoefBp),
    };
  }
  const [invoicePrices, raise] = await Promise.all([
    loadInvoicePrices(supabase, library),
    loadUndoableRaise(supabase),
  ]);
  return {
    kind: "library",
    library,
    rights,
    trades,
    catalogue,
    raise,
    invoicePrices,
  };
}
