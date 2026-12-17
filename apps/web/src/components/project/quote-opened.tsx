"use client";

import { useEffect } from "react";
import { markQuoteOpened } from "@/lib/project/quote-actions";

/**
 * Compte l'ouverture du devis par le particulier (F-306, ADR 0498) : une fois par affichage de
 * l'écran, depuis le navigateur ; la base écarte un second appel aussitôt.
 */
export function QuoteOpened({ quoteId }: { quoteId: string }) {
  useEffect(() => {
    void markQuoteOpened(quoteId);
  }, [quoteId]);
  return null;
}
