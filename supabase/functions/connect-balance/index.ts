// Edge Function connect-balance (F-498, ADR 0658) : « Mon solde » de l'artisan, lu en direct chez
// Stripe et géré depuis MENAO. Le patron seul, avec son jeton.
// - « lire » : solde, virements avec leur contenu, rythme, compte bancaire, frais du mois ;
// - « suite » : virements plus anciens ;
// - « virer » : envoie le solde disponible vers sa banque (la sienne, déjà enregistrée chez Stripe) ;
// - « rythme » : fréquence des virements automatiques ;
// - « session » : formulaire Stripe qui change l'IBAN (Stripe identifie l'artisan, MENAO ne voit rien).
// L'argent va des clients à l'artisan (ADR 0011) : MENAO n'en reçoit jamais, aucune commission.
// Journaux : codes d'erreur de Stripe seulement (CLAUDE.md règle 11).
import type { SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import {
  balanceSince,
  connectBalanceFromStripe,
  demoBalance,
  type KnownPayment,
  payoutContent,
  type PayoutContent,
  payoutRequestCents,
  payoutScheduleParams,
  payoutsToOpen,
} from "../../../packages/core/src/connect-balance.ts";
import { connectSchedule, parisMonthStart } from "../../../packages/core/src/connect-overview.ts";
import { adminClient, currentArtisan, isSalesDemo, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { logStripeError, stripeClient } from "../_shared/stripe.ts";

const PAGE = 12;
/** Mouvements d'un même virement : bien au-delà de ce qu'un artisan encaisse en une semaine. */
const MAX_LINES = 200;
const MAX_MOVEMENTS = 500;
const PAYOUT_ID = /^po_[A-Za-z0-9]{6,64}$/;
/** Comptes fictifs de nos démonstrations : jamais un identifiant de Stripe (« acct_1… »). */
const DEMO_ACCOUNT = /^acct_(demo|essai)_/;
const KEY = /^[0-9a-f-]{36}$/;

type Body = {
  action?: unknown;
  cursor?: unknown;
  amountCents?: unknown;
  key?: unknown;
  interval?: unknown;
};
type KnownRow = {
  payment_intent: string;
  client: string | null;
  titre: string | null;
  tranche: string | null;
  chantier_id: string | null;
  montant: number;
  paye_le: string | null;
};
const knownPayment = (row: KnownRow): KnownPayment => ({
  paymentIntent: row.payment_intent,
  client: row.client,
  title: row.titre,
  tranche: row.tranche,
  chantierId: row.chantier_id,
});

async function knownPayments(admin: SupabaseClient, artisanId: string, intents: string[] | null) {
  if (intents?.length === 0) return [];
  const { data, error } = await admin.rpc("connect_known_payments", {
    p_artisan_id: artisanId,
    p_intents: intents,
  });
  // Sans les noms, les montants restent justes : « Paiement » au lieu du client.
  if (error) console.error("connect-balance : paiements reconnus", error.code);
  return (data ?? []) as KnownRow[];
}

/** Solde et virements ; `cursor` : virements plus anciens que celui-ci. */
async function read(
  admin: SupabaseClient,
  stripe: Stripe,
  artisanId: string,
  accountId: string,
  cursor: string | null,
) {
  const onAccount = { stripeAccount: accountId };
  const now = new Date();
  const monthStart = parisMonthStart(now);
  const listed = stripe.payouts
    .list({ limit: PAGE, ...(cursor ? { starting_after: cursor } : {}) }, onAccount)
    .then(async (payouts) => ({
      payouts,
      contents: new Map(
        (
          await Promise.all(
            payoutsToOpen(payouts.data).map(async (id): Promise<[string, PayoutContent] | null> => {
              try {
                const lines = await stripe.balanceTransactions
                  .list({ payout: id, limit: 100, expand: ["data.source"] }, onAccount)
                  .autoPagingToArray({ limit: MAX_LINES });
                return [id, payoutContent(lines)];
              } catch (error) {
                logStripeError("connect-balance contenu", error);
                return null;
              }
            }),
          )
        ).filter((entry) => entry !== null),
      ),
    }));
  const [balance, account, movements, { payouts, contents }] = await Promise.all([
    stripe.balance.retrieve({}, onAccount),
    stripe.accounts.retrieve(accountId),
    cursor
      ? []
      : stripe.balanceTransactions
          .list({ created: { gte: balanceSince(monthStart, now) }, limit: 100 }, onAccount)
          .autoPagingToArray({ limit: MAX_MOVEMENTS }),
    listed,
  ]);
  const intents = [...contents.values()].flatMap((c) =>
    c.movements.flatMap((m) => m.paymentIntent ?? []),
  );
  const known = await knownPayments(admin, artisanId, [...new Set(intents)]);
  return connectBalanceFromStripe({
    balance,
    payouts: payouts.data,
    morePayouts: payouts.has_more,
    account,
    transactions: movements,
    monthStart,
    contents,
    known: new Map(known.map((row) => [row.payment_intent, knownPayment(row)])),
  });
}

async function allowed(admin: SupabaseClient, key: string, max: number): Promise<boolean> {
  const { data } = await admin.rpc("consume_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: 3600,
  });
  return data === true;
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const ctx = await currentArtisan(req, admin);
    if (!ctx) return json({ status: "forbidden" }, 403);
    const { user, artisan } = ctx;
    const body = (await req.json().catch(() => ({}))) as Body;
    const action = body.action ?? "lire";
    const writes = action === "virer" || action === "rythme" || action === "session";
    if (!(await allowed(admin, `connect-balance:${user.id}`, 240))) {
      return json({ status: "rate_limited" }, 429);
    }
    if (writes && !(await allowed(admin, `connect-balance-ecrire:${user.id}`, 30))) {
      return json({ status: "rate_limited" }, 429);
    }

    const { data: row } = await admin
      .from("artisans")
      .select("stripe_account_id, connect_charges_enabled")
      .eq("id", artisan.id)
      .single();
    const accountId: string | null = row?.stripe_account_id ?? null;

    // Compte de démonstration (F-478, F-260) : aucun vrai compte Stripe derrière, ses paiements
    // d'exemple en tiennent lieu et rien ne part.
    if (isSalesDemo(user) || DEMO_ACCOUNT.test(accountId ?? "")) {
      if (action !== "lire") return json({ status: "demo" });
      const rows = await knownPayments(admin, artisan.id, null);
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
        new Date(),
      );
      const paid = rows.flatMap((row) =>
        row.paye_le
          ? [{ ...knownPayment(row), amountCents: Number(row.montant), paidOn: row.paye_le }]
          : [],
      );
      return json({ status: "ok", balance: demoBalance(paid, today) });
    }

    if (!accountId || !row?.connect_charges_enabled) return json({ status: "no_account" });

    try {
      const stripe = stripeClient();
      const onAccount = { stripeAccount: accountId };

      if (action === "lire") {
        return json({
          status: "ok",
          balance: await read(admin, stripe, artisan.id, accountId, null),
        });
      }

      if (action === "suite") {
        if (typeof body.cursor !== "string" || !PAYOUT_ID.test(body.cursor)) {
          return json({ status: "invalid" }, 400);
        }
        const { payouts, nextCursor } = await read(
          admin,
          stripe,
          artisan.id,
          accountId,
          body.cursor,
        );
        return json({ status: "ok", payouts, nextCursor });
      }

      if (action === "virer") {
        if (typeof body.key !== "string" || !KEY.test(body.key)) {
          return json({ status: "invalid" }, 400);
        }
        const balance = await stripe.balance.retrieve({}, onAccount);
        const available = balance.available
          .filter((b) => b.currency === "eur")
          .reduce((total, b) => total + b.amount, 0);
        const amount = payoutRequestCents(body.amountCents, available);
        if (amount === null) return json({ status: "changed" });
        // Clé posée par l'écran : un deuxième appui, ou un réseau qui coupe, ne vire pas deux fois.
        const payout = await stripe.payouts.create(
          { amount, currency: "eur" },
          { ...onAccount, idempotencyKey: `menao-virement-${artisan.id}-${body.key}` },
        );
        const arrivesOn = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
          new Date(payout.arrival_date * 1000),
        );
        return json({ status: "ok", amountCents: payout.amount, arrivesOn });
      }

      if (action === "rythme") {
        const current = connectSchedule(await stripe.accounts.retrieve(accountId));
        const schedule = payoutScheduleParams(body.interval, current);
        if (!schedule) return json({ status: "invalid" }, 400);
        const account = await stripe.accounts.update(accountId, {
          settings: { payouts: { schedule } },
        } as Stripe.AccountUpdateParams);
        return json({ status: "ok", schedule: connectSchedule(account) });
      }

      if (action === "session") {
        const publishableKey = env("STRIPE_PUBLISHABLE_KEY");
        if (!publishableKey) return json({ status: "unavailable" }, 503);
        // Site : gestion du compte. Application : écran des virements, seul bloc proposé par Stripe
        // sur téléphone. L'IBAN se change dans les deux.
        const session = await stripe.accountSessions.create({
          account: accountId,
          components: {
            account_management: {
              enabled: true,
              features: { external_account_collection: true },
            },
          },
        });
        return json({ status: "ok", clientSecret: session.client_secret, publishableKey });
      }
      return json({ status: "invalid" }, 400);
    } catch (error) {
      logStripeError(`connect-balance ${String(action)}`, error);
      if (action === "virer" && error instanceof Stripe.errors.StripeError) {
        if (error.code === "balance_insufficient") return json({ status: "changed" });
        // Compte bancaire absent ou virements arrêtés par Stripe : à régler, pas à réessayer.
        if (error.type === "StripeInvalidRequestError") return json({ status: "refused" });
      }
      return json({ status: "unavailable" }, 503);
    }
  }),
);
