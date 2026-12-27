import "server-only";
import { normalizePartnerCode } from "@menao/core";
import { parseCommercialCard } from "@menao/validation";
import { cache } from "react";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Commercial actif désigné par le code de sa carte de visite (F-445, ADR 0608), ou null : code
 * inconnu, commercial suspendu, ou code d'un partenaire ou d'un parrain. Lu sans session.
 */
export const loadCommercialCard = cache(async (raw: string) => {
  const code = normalizePartnerCode(raw);
  if (!code) return null;
  return parseCommercialCard(
    await mustRead(() => createPublicClient().rpc("commercial_card", { p_code: code })),
  );
});
