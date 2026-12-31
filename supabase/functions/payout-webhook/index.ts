// Edge Function payout-webhook (F-498, ADR 0658) : prévient l'artisan quand Stripe envoie un
// virement à sa banque, quand il arrive, et quand sa banque le refuse. Point de réception Connect
// à part de stripe-webhook, avec son propre secret : il n'écrit que des alertes, jamais d'argent.
// Signature vérifiée, traitement idempotent (webhook_events), CLAUDE.md règle 9. Aucune donnée
// personnelle journalisée.
import Stripe from "stripe";
import { PAYOUT_EVENTS, payoutAlert } from "../../../packages/core/src/connect-balance.ts";
import { webhookErrorCode } from "../../../packages/core/src/webhook.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { stripeClient } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("STRIPE_PAYOUT_WEBHOOK_SECRET");
  if (!secret) return json({ error: "indisponible" }, 503);
  const payload = await req.text();
  const stripe = stripeClient();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      payload,
      req.headers.get("stripe-signature") ?? "",
      secret,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return json({ error: "signature invalide" }, 400);
  }
  if (!event.account || !PAYOUT_EVENTS.includes(event.type)) return json({ received: true });

  const admin = adminClient();
  const { error: insertError } = await admin
    .from("webhook_events")
    .insert({ id: event.id, type: event.type });
  if (insertError) {
    if (insertError.code !== "23505") return json({ error: "indisponible" }, 503);
    const { data: seen } = await admin
      .from("webhook_events")
      .select("processed_at")
      .eq("id", event.id)
      .single();
    if (seen?.processed_at) return json({ received: true, duplicate: true });
  }

  try {
    // Relu chez Stripe : l'état du moment (un « parti » reçu après l'arrivée ne se dit plus), et
    // les quatre derniers chiffres du compte bancaire.
    const { id } = event.data.object as Stripe.Payout;
    const payout = await stripe.payouts.retrieve(
      id,
      { expand: ["destination"] },
      { stripeAccount: event.account },
    );
    const alert = payoutAlert(event.type, payout);
    if (alert) {
      const { data, error } = await admin.rpc("record_payout_alert", {
        p_stripe_account_id: event.account,
        p_moment: alert.moment,
        p_payout_id: alert.payoutId,
        p_amount_cents: alert.amountCents,
        p_arrival: alert.arrivalDate,
        p_last4: alert.last4,
        p_refusal: alert.refusal,
      });
      if (error) throw error;
      if (data === "inconnu") console.error("payout-webhook : compte sans artisan correspondant");
    }
    await admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("id", event.id);
    return json({ received: true });
  } catch (error) {
    const code = webhookErrorCode(error);
    await admin.rpc("record_webhook_failure", { p_event_id: event.id, p_error: code });
    console.error(`payout-webhook : échec du traitement (${event.type})`, code);
    return json({ error: "traitement impossible" }, 500);
  }
});
