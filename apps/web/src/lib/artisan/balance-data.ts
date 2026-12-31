import type { BalancePayout, ConnectBalance, PayoutInterval, PayoutSchedule } from "@menao/core";
import type { AgendaClient } from "./agenda-data";

/** « Mon solde » (F-498, ADR 0658) : lu en direct chez Stripe par connect-balance, jamais copié. */
export const balanceKey = (artisanId: string) => ["solde-stripe", artisanId] as const;
export const payoutAlertsKey = (artisanId: string) => ["solde-alertes", artisanId] as const;
/** Une minute : l'argent bouge une fois par jour, Stripe n'est pas relu à chaque écran. */
export const BALANCE_STALE_MS = 60_000;

/** Première page : le solde et les derniers virements ; ensuite, des virements plus anciens. */
export type BalancePageData = {
  /** `null` : compte de paiement pas encore ouvert ; absent : page de virements plus anciens. */
  balance?: ConnectBalance | null;
  payouts: BalancePayout[];
  nextCursor: string | null;
};

type Reply = { status: string } & Record<string, unknown>;

/** Réponse de la fonction, quel que soit le code HTTP ; `failed` sans réseau. */
async function call(supabase: AgendaClient, body: Record<string, unknown>): Promise<Reply> {
  const { data, error } = await supabase.functions.invoke<Reply>("connect-balance", { body });
  if (data) return data;
  const response = (error as { context?: unknown } | null)?.context;
  const reply =
    response instanceof Response
      ? ((await response.json().catch(() => null)) as Reply | null)
      : null;
  return reply?.status ? reply : { status: "failed" };
}

export async function fetchBalancePage(
  supabase: AgendaClient,
  cursor: string | null,
): Promise<BalancePageData> {
  const reply = await call(supabase, cursor ? { action: "suite", cursor } : { action: "lire" });
  if (reply.status === "no_account") return { balance: null, payouts: [], nextCursor: null };
  if (reply.status !== "ok") throw new Error(`connect-balance : ${reply.status}`);
  if (cursor)
    return {
      payouts: reply.payouts as BalancePayout[],
      nextCursor: reply.nextCursor as string | null,
    };
  const balance = reply.balance as ConnectBalance;
  return { balance, payouts: balance.payouts, nextCursor: balance.nextCursor };
}

/** Vire le solde disponible vers la banque de l'artisan ; `key` : une seule fois par demande. */
export async function sendPayout(supabase: AgendaClient, amountCents: number, key: string) {
  const reply = await call(supabase, { action: "virer", amountCents, key });
  return reply.status === "ok"
    ? { amountCents: reply.amountCents as number, arrivesOn: reply.arrivesOn as string }
    : { error: reply.status };
}

export async function savePayoutInterval(supabase: AgendaClient, interval: PayoutInterval) {
  const reply = await call(supabase, { action: "rythme", interval });
  return reply.status === "ok"
    ? { schedule: reply.schedule as PayoutSchedule | null }
    : { error: reply.status };
}

export async function openBankSession(supabase: AgendaClient) {
  const reply = await call(supabase, { action: "session" });
  return reply.status === "ok"
    ? {
        clientSecret: reply.clientSecret as string,
        publishableKey: reply.publishableKey as string,
      }
    : { error: reply.status };
}

export async function fetchPayoutAlerts(supabase: AgendaClient): Promise<boolean> {
  const { data } = await supabase.rpc("my_payout_alerts");
  return data ?? true;
}

export async function savePayoutAlerts(supabase: AgendaClient, enabled: boolean): Promise<boolean> {
  const { error } = await supabase.rpc("set_payout_alerts", { p_enabled: enabled });
  return !error;
}
