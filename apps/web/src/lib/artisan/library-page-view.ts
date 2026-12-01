import "server-only";
import { formatCoefficient } from "@menao/core";
import type { ComponentProps } from "react";
import type { MenaoLibraryStart } from "@/components/pro/menao-library-start";
import type { createClient } from "@/lib/supabase/server";
import { loadLibrary, loadMenaoTrades, tradeLabels, type Library } from "./library";
import { loadInvoicePrices } from "./library-invoices";
import { loadUndoableRaise, type UndoableRaise } from "./library-raise";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Tout ce qu'affiche la Bibliothèque d'ouvrages (F-141, mode appli, ADR 0412) : premier passage
 * (F-147) ou ouvrages et fournitures. Lu au premier affichage et à chaque relecture.
 */
export type LibraryPageView =
  | ({
      kind: "start";
      /** Fournitures et réglages, pour créer un ouvrage avant le premier passage. */
      library: Library;
    } & ComponentProps<typeof MenaoLibraryStart>)
  | {
      kind: "library";
      library: Library;
      labels: { code: string; label: string }[];
      /** Hausse en un geste encore annulable (F-149). */
      raise: UndoableRaise | null;
      /** Prix d'achat repérés dans les factures lues dans Dépenses (F-149). */
      invoicePrices: { changes: number; fresh: number };
    };

export async function loadLibraryPageView(
  supabase: Client,
  artisanId: string,
): Promise<LibraryPageView> {
  const library = await loadLibrary(supabase);
  // Premier passage (F-147) : bibliothèque MENAO, import ou devis, et les deux réglages.
  if (!library.onboarded) {
    return {
      kind: "start",
      library,
      trades: await loadMenaoTrades(supabase, artisanId),
      devisCount: library.works.length,
      hourPriceCents: library.settings.hourPriceCents,
      coef: formatCoefficient(library.settings.supplyCoefBp),
    };
  }
  const hasMenao = library.works.some((w) => w.source === "menao");
  const [invoicePrices, labels, raise] = await Promise.all([
    loadInvoicePrices(supabase, library),
    hasMenao ? tradeLabels(supabase) : Promise.resolve([]),
    loadUndoableRaise(supabase),
  ]);
  return {
    kind: "library",
    library,
    labels,
    raise,
    invoicePrices: { changes: invoicePrices.changes.length, fresh: invoicePrices.fresh.length },
  };
}
