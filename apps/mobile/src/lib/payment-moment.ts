import { moneyEnsemble } from "@menao/core";
import type { Href } from "expo-router";
import { kv } from "./kv";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * Moment « paiement reçu » (lot 101, F-245, ADR 0443) : ouvert en plein écran depuis la
 * notification d'un paiement reçu par l'artisan (acompte, démarrage, solde), une seule fois avec
 * vibration par notification.
 */
export const PAYMENT_MOMENT_TYPES = ["acompte_paye", "demarrage_paye", "solde_paye"] as const;
export type PaymentMomentType = (typeof PAYMENT_MOMENT_TYPES)[number];

const KINDS = {
  acompte_paye: "acompte",
  demarrage_paye: "demarrage",
  solde_paye: "solde",
} as const;

const isMomentType = (type: unknown): type is PaymentMomentType =>
  typeof type === "string" && (PAYMENT_MOMENT_TYPES as readonly string[]).includes(type);

const text = (data: Record<string, unknown>, key: string) =>
  typeof data[key] === "string" && data[key] ? (data[key] as string) : null;

/**
 * Écran du moment pour une notification (centre de notifications ou push), ou null si ce n'est
 * pas un paiement reçu par l'artisan ou si le montant manque.
 */
export function paymentMomentHref(
  id: string,
  type: unknown,
  data: Record<string, unknown> | null | undefined,
): Href | null {
  if (!isMomentType(type) || !data || data.destinataire !== "artisan") return null;
  const montant = data.montant;
  const chantier = text(data, "chantier_id");
  if (typeof montant !== "number" || !Number.isInteger(montant) || montant <= 0 || !chantier) {
    return null;
  }
  return {
    pathname: "/pro-paiement-recu",
    params: {
      id,
      type,
      montant: String(montant),
      chantier,
      titre: text(data, "titre") ?? "",
      client: text(data, "client") ?? "",
    },
  };
}

const SEEN_KEY = "menao.payment-moments-seen";

/** Vrai la première fois que le moment de cette notification s'affiche sur ce téléphone. */
export async function firstMomentView(id: string): Promise<boolean> {
  const raw = await kv.get(SEEN_KEY);
  let seen: string[] = [];
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) seen = parsed.filter((v): v is string => typeof v === "string");
  } catch {
    seen = [];
  }
  if (seen.includes(id)) return false;
  await kv.set(SEEN_KEY, JSON.stringify([id, ...seen].slice(0, 50)));
  return true;
}

/** Ce qui complète le moment : numéro de la facture du paiement et encaissé du mois. */
export type PaymentMomentExtras = { invoice: string | null; month: string; monthCents: number };

export async function loadPaymentMomentExtras(
  chantierId: string,
  type: PaymentMomentType,
): Promise<PaymentMomentExtras | null> {
  const [invoice, payments] = await Promise.all([
    supabase
      .from("invoices")
      .select("numero")
      .eq("artisan_id", await myArtisanKey())
      .eq("chantier_id", chantierId)
      .eq("kind", KINDS[type])
      .order("issued_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("payments").select("amount_cents, paid_at").eq("status", "paye"),
  ]);
  if (payments.error) return null;
  const e = moneyEnsemble(
    {
      payments: (payments.data ?? []).map((p) => ({
        amountCents: p.amount_cents,
        paidAt: p.paid_at,
      })),
      invoices: [],
      expenses: [],
    },
    new Date(),
  );
  return { invoice: invoice.data?.numero ?? null, month: e.month, monthCents: e.monthCents };
}

export { isMomentType };
