import type { BalancePayout, ConnectBalance, PayoutInterval, PayoutSchedule } from "@menao/core";
import { examplesActive } from "./examples";
import { screenGeneration } from "./screen-cache";
import { supabase } from "./supabase";

/** Lu en direct chez Stripe par `connect-balance` (F-498, ADR 0658), comme sur le site. */
export type BalanceData = {
  /** `null` : compte de paiement pas encore ouvert. */
  balance: ConnectBalance | null;
};

type Reply = { status: string } & Record<string, unknown>;

async function call(body: Record<string, unknown>): Promise<Reply> {
  const { data, error } = await supabase.functions.invoke<Reply>("connect-balance", { body });
  if (data) return data;
  const response = (error as { context?: unknown } | null)?.context;
  const reply =
    response instanceof Response
      ? ((await response.json().catch(() => null)) as Reply | null)
      : null;
  return reply?.status ? reply : { status: "failed" };
}

/** Une minute : Stripe n'est pas relu à chaque passage sur l'onglet. Un autre compte repart de zéro. */
const FRESH_MS = 60_000;
let last: { at: number; generation: number; data: BalanceData } | null = null;

/** `null` : espace d'exemples ou lecture impossible. */
export async function loadBalance(): Promise<BalanceData | null> {
  if (await examplesActive()) return null;
  const generation = screenGeneration();
  if (last && last.generation === generation && Date.now() - last.at < FRESH_MS) return last.data;
  const reply = await call({ action: "lire" });
  if (reply.status !== "ok" && reply.status !== "no_account") return null;
  const data = { balance: reply.status === "ok" ? (reply.balance as ConnectBalance) : null };
  last = { at: Date.now(), generation, data };
  return data;
}

/** Après un virement ou un tirage de l'écran : la prochaine lecture redemande à Stripe. */
export function forgetBalance() {
  last = null;
}

export async function loadOlderPayouts(
  cursor: string,
): Promise<{ payouts: BalancePayout[]; nextCursor: string | null } | null> {
  const reply = await call({ action: "suite", cursor });
  return reply.status === "ok"
    ? {
        payouts: reply.payouts as BalancePayout[],
        nextCursor: reply.nextCursor as string | null,
      }
    : null;
}

/** Vire le solde disponible vers la banque de l'artisan ; `key` : une seule fois par demande. */
export async function sendPayout(amountCents: number, key: string) {
  const reply = await call({ action: "virer", amountCents, key });
  if (reply.status === "ok" || reply.status === "changed") forgetBalance();
  return reply.status === "ok"
    ? { amountCents: reply.amountCents as number, arrivesOn: reply.arrivesOn as string }
    : { error: reply.status };
}

export async function savePayoutInterval(interval: PayoutInterval) {
  const reply = await call({ action: "rythme", interval });
  if (reply.status === "ok") forgetBalance();
  return reply.status === "ok"
    ? { schedule: reply.schedule as PayoutSchedule | null }
    : { error: reply.status };
}

export async function loadPayoutAlerts(): Promise<boolean> {
  const { data } = await supabase.rpc("my_payout_alerts");
  return data ?? true;
}

export async function savePayoutAlerts(enabled: boolean): Promise<boolean> {
  const { error } = await supabase.rpc("set_payout_alerts", { p_enabled: enabled });
  return !error;
}
