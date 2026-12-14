import {
  PAYMENT_KINDS,
  SETTLEMENT_METHODS,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  type PaymentKind,
  type SettlementMethod,
} from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

/**
 * Règlements et réception notés par l'entreprise dans l'appli (lot 111 C1, ADR 0481) : mêmes
 * fonctions de la base que le site, qui vérifient l'entreprise, l'étape et le montant.
 */
type Result = { ok: true; numero: string | null } | { ok: false; error: string };

const message = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

const settlementSchema = z.object({
  id: z.uuid(),
  chantierId: z.uuid(),
  kind: z.enum(PAYMENT_KINDS),
  method: z.enum(SETTLEMENT_METHODS),
  receivedOn: z.iso.date(),
  reference: z.string().max(SETTLEMENT_REFERENCE_MAX_LENGTH),
});

export async function recordSettlement(input: {
  id: string;
  chantierId: string;
  kind: PaymentKind;
  method: SettlementMethod;
  receivedOn: string;
  reference: string;
}): Promise<Result> {
  const parsed = settlementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { data, error } = await supabase.rpc("artisan_record_settlement", {
    p_id: parsed.data.id,
    p_chantier_id: parsed.data.chantierId,
    p_kind: parsed.data.kind,
    p_method: parsed.data.method,
    p_received_on: parsed.data.receivedOn,
    p_reference: parsed.data.reference.trim() || undefined,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: (data as { numero?: string | null } | null)?.numero ?? null };
}

export async function recordReception(input: {
  chantierId: string;
  receivedOn: string;
  reserves: string;
}): Promise<Result> {
  const { error } = await supabase.rpc("artisan_record_reception", {
    p_chantier_id: input.chantierId,
    p_received_on: input.receivedOn,
    p_reserves: input.reserves.trim() || undefined,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, numero: null };
}
