// Edge Function stripe-webhook (F-15, F-31) : seule écriture des abonnements, des paiements des
// chantiers (comptes connectés des artisans, dont l'acompte d'un avenant, lot 112 F2, et les
// situations payées depuis le lien du devis, lot 113), des avoirs après un remboursement fait
// dans Stripe (lot 118), des recharges de minutes (ADR 0233) et des factures de MENAO pour la
// facture électronique (lot F, ADR 0507). Signature vérifiée, traitement idempotent (table
// webhook_events), CLAUDE.md règle 9. Aucune donnée personnelle journalisée.
import Stripe from "stripe";
import { connectAccountFromStripe } from "../../../packages/core/src/connect.ts";
import { paymentStatusFromCheckout } from "../../../packages/core/src/payment.ts";
import {
  refundsToCredit,
  type StripeRefundLike,
} from "../../../packages/core/src/stripe-refund.ts";
import { webhookErrorCode } from "../../../packages/core/src/webhook.ts";
import { menaoInvoiceSnapshot } from "../../../packages/core/src/menao-einvoice.ts";
import { softwareSubscriptionFromStripe } from "../../../packages/core/src/software-billing.ts";
import {
  invoiceSubscriptionId,
  paidSubscriptionInvoice,
  subscriptionFromStripe,
  subscriptionGrantsAccess,
  type SubscriptionSnapshot,
  type SubscriptionStatus,
} from "../../../packages/core/src/billing.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { saveConnectAccount } from "../_shared/connect.ts";
import { applyFreeMonths } from "../_shared/referral.ts";
import { env } from "../_shared/env.ts";
import { stripeClient } from "../_shared/stripe.ts";
import { syncSoftwareSubscription } from "../_shared/software-subscription.ts";
import { subscriptionFromSetup } from "../_shared/subscription-setup.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

// Factures et avoirs Stripe de MENAO, gardés pour la facture électronique (lot F, ADR 0507).
const MENAO_INVOICE_EVENTS = new Set(["invoice.finalized", "invoice.paid", "credit_note.created"]);

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const signature = req.headers.get("stripe-signature");
  const payload = await req.text();
  const stripe = stripeClient();

  // Deux points de terminaison Stripe : compte de la plateforme (abonnements) et comptes
  // connectés (Connect), chacun avec son secret de signature.
  let event: Stripe.Event | null = null;
  for (const secret of [env("STRIPE_WEBHOOK_SECRET"), env("STRIPE_CONNECT_WEBHOOK_SECRET")].filter(
    Boolean,
  )) {
    try {
      event = await stripe.webhooks.constructEventAsync(
        payload,
        signature ?? "",
        secret,
        undefined,
        Stripe.createSubtleCryptoProvider(),
      );
      break;
    } catch {
      // secret suivant
    }
  }
  if (!event) return json({ error: "signature invalide" }, 400);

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
    let subscription: unknown = null;
    if (SUBSCRIPTION_EVENTS.has(event.type)) {
      subscription = event.data.object;
    } else if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (typeof session.subscription === "string")
        subscription = await stripe.subscriptions.retrieve(session.subscription);
      // IBAN ou carte enregistré dans MENAO : l'abonnement est créé ici (F-336, ADR 0519).
      else if (!event.account) subscription = await subscriptionFromSetup(stripe, session);
    }
    // Logiciel seul (F-515, ADR 0674) : à part des formules, relu chez Stripe avant d'être recopié.
    const software = softwareSubscriptionFromStripe(subscription);
    if (software) {
      await syncSoftwareSubscription(admin, stripe, software.id);
    } else if (subscription) {
      const snapshot = subscriptionFromStripe(subscription);
      if (snapshot) await saveSubscription(admin, snapshot);
    }
    // Facture d'abonnement payée : premier paiement réel (prime du prescripteur, F-59 ; mois
    // offerts du parrainage, F-60), puis pose des mois offerts en attente (même à 0 €).
    const paidSubscription =
      event.type === "invoice.paid" && !event.account
        ? invoiceSubscriptionId(event.data.object)
        : null;
    if (paidSubscription) {
      const paid = paidSubscriptionInvoice(event.data.object);
      if (paid) {
        const { error } = await admin.rpc("record_subscription_payment", {
          p_stripe_subscription_id: paid.stripeSubscriptionId,
        });
        if (error) throw error;
      }
      // Mois offert de démarrage (ADR 0160) : plus accordé depuis le 17/12/2026 (ADR 0501).
      await applyFreeMonths(admin, stripe, paidSubscription);
    }
    // Facture ou avoir de MENAO (abonnement, recharge) : image figée pour la facture électronique,
    // seulement interrupteur ouvert (lot F, ADR 0507).
    if (!event.account && MENAO_INVOICE_EVENTS.has(event.type)) {
      const snapshot = menaoInvoiceSnapshot(event.data.object);
      if (snapshot) {
        const { error } = await admin.rpc("menao_invoice_upsert", { p_snapshot: snapshot });
        if (error) throw error;
      }
    }
    // Recharge de minutes de voix payée sur le compte de la plateforme (ADR 0233) : créditée une
    // seule fois par session.
    if (!event.account && event.type === "checkout.session.completed") {
      await saveVoiceTopUp(admin, event.data.object as Stripe.Checkout.Session);
    }
    // Paiement d'un chantier, sur le compte connecté de l'artisan (ADR 0011, ADR 0023).
    if (event.account && event.type.startsWith("checkout.session.")) {
      await savePayment(
        admin,
        event.account,
        event.type,
        event.data.object as Stripe.Checkout.Session,
      );
    }
    // Remboursement fait directement dans Stripe par l'artisan (lot 118, ADR 0502) : avoir
    // automatique sur la facture du paiement, une seule fois par remboursement.
    if (
      event.account &&
      (event.type === "charge.refunded" || event.type === "charge.refund.updated")
    ) {
      await saveRefunds(admin, stripe, event.account, event.type, event.data.object);
    }
    if (event.type === "account.updated") {
      const account = connectAccountFromStripe(event.data.object);
      if (account && !(await saveConnectAccount(admin, account))) {
        console.error("stripe-webhook : compte connecté sans artisan correspondant");
      }
    }
    await admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("id", event.id);
    return json({ received: true });
  } catch (error) {
    // Stripe renverra l'événement (traité à nouveau, faute de processed_at) ; l'échec reste
    // visible dans le back-office, avec un code technique seulement (ADR 0051).
    const code = webhookErrorCode(error);
    await admin.rpc("record_webhook_failure", { p_event_id: event.id, p_error: code });
    console.error(`stripe-webhook : échec du traitement (${event.type})`, code);
    return json({ error: "traitement impossible" }, 500);
  }
});

/** Recharge de minutes (billing-topup) : métadonnées posées à la création, paiement reçu. */
async function saveVoiceTopUp(admin: SupabaseClient, session: Stripe.Checkout.Session) {
  const meta = session.metadata ?? {};
  if (session.mode !== "payment" || meta.menao_kind !== "recharge_minutes") return;
  if (session.payment_status !== "paid" || !meta.artisan_id || !meta.offer) return;
  const { error } = await admin.rpc("voice_credit_topup", {
    p_artisan_id: meta.artisan_id,
    p_stripe_session_id: session.id,
    p_offer_code: meta.offer,
    p_amount_ht_cents: session.amount_subtotal ?? 0,
  });
  if (error) throw error;
}

// Retenue de garantie (lot 114, ADR 0492) : payée par carte depuis le lien, enregistrée par
// record_payment comme une tranche, sans nouvelle facture.
const CHANTIER_KINDS = new Set([
  "acompte",
  "solde",
  "demarrage",
  "acompte_avenant",
  "situation",
  "retenue",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Paiement retrouvé par les métadonnées posées à la création (devis, tranche, et avenant pour
 * l'acompte d'un avenant, lot 112 F2) ; compte et montant vérifiés en base. Rejoué, il ne change
 * rien (record_payment est idempotent, comme la facture qu'il crée).
 */
async function savePayment(
  admin: SupabaseClient,
  account: string,
  type: string,
  session: Stripe.Checkout.Session,
) {
  const quoteId = session.metadata?.menao_quote_id;
  const kind = session.metadata?.menao_kind;
  const amendmentId = session.metadata?.menao_amendment_id;
  const status = paymentStatusFromCheckout(type, session.payment_status);
  if (session.mode !== "payment" || !quoteId || !kind || !CHANTIER_KINDS.has(kind) || !status) {
    return;
  }
  // Acompte d'avenant : l'avenant est obligatoire (plusieurs par devis) ; sinon, jamais d'avenant.
  if (kind === "acompte_avenant" && (!amendmentId || !UUID.test(amendmentId))) {
    console.error(`stripe-webhook : acompte d'avenant sans avenant (${type})`);
    return;
  }
  // Situation payée par carte depuis le lien (lot 113, ADR 0491) : la facture existe déjà,
  // record_invoice_payment la marque payée (idempotent).
  if (kind === "situation") {
    const invoiceId = session.metadata?.menao_invoice_id;
    if (!invoiceId || !UUID.test(invoiceId)) {
      console.error(`stripe-webhook : situation sans facture (${type})`);
      return;
    }
    const { data: outcome, error } = await admin.rpc("record_invoice_payment", {
      p_invoice_id: invoiceId,
      p_stripe_account_id: account,
      p_session_id: session.id,
      p_payment_intent_id:
        typeof session.payment_intent === "string" ? session.payment_intent : null,
      p_amount_cents: session.amount_total ?? 0,
      p_status: status,
    });
    if (error) throw error;
    if (outcome === "incoherent" || outcome === "inconnu" || outcome === "double") {
      console.error(`stripe-webhook : paiement de situation ${outcome} (${type})`);
    }
    return;
  }
  const { data: outcome, error } = await admin.rpc("record_payment", {
    p_quote_id: quoteId,
    p_kind: kind,
    p_stripe_account_id: account,
    p_session_id: session.id,
    p_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
    p_amount_cents: session.amount_total ?? 0,
    p_status: status,
    ...(kind === "acompte_avenant" ? { p_amendment_id: amendmentId } : {}),
  });
  if (error) throw error;
  if (outcome === "incoherent" || outcome === "inconnu") {
    console.error(`stripe-webhook : paiement ${outcome} (${type})`);
  }
}

/**
 * Remboursements d'un paiement de chantier : la liste est relue chez Stripe (l'événement
 * charge.refunded ne la porte pas toujours) ; record_stripe_refund écarte les doublons.
 */
async function saveRefunds(
  admin: SupabaseClient,
  stripe: Stripe,
  account: string,
  type: string,
  object: unknown,
) {
  let refunds: StripeRefundLike[];
  if (type === "charge.refund.updated") {
    refunds = [object as StripeRefundLike];
  } else {
    const charge = object as Stripe.Charge;
    const list = await stripe.refunds.list(
      { charge: charge.id, limit: 100 },
      { stripeAccount: account },
    );
    refunds = list.data as unknown as StripeRefundLike[];
  }
  for (const r of refundsToCredit(refunds)) {
    const { data: outcome, error } = await admin.rpc("record_stripe_refund", {
      p_stripe_account_id: account,
      p_payment_intent_id: r.paymentIntentId,
      p_refund_id: r.refundId,
      p_amount_cents: r.amountCents,
    });
    if (error) throw error;
    if (outcome === "incoherent" || outcome === "inconnu") {
      console.error(`stripe-webhook : remboursement ${outcome} (${type})`);
    }
  }
}

async function saveSubscription(admin: SupabaseClient, s: SubscriptionSnapshot) {
  // Artisan : métadonnée posée à la création (Checkout), sinon client Stripe enregistré.
  let artisanId: string | null = null;
  if (s.artisanId) {
    const { data } = await admin.from("artisans").select("id").eq("id", s.artisanId).maybeSingle();
    artisanId = data?.id ?? null;
  }
  if (!artisanId) {
    const { data } = await admin
      .from("artisans")
      .select("id")
      .eq("stripe_customer_id", s.stripeCustomerId)
      .maybeSingle();
    artisanId = data?.id ?? null;
  }
  if (!artisanId) {
    console.error("stripe-webhook : abonnement sans artisan correspondant");
    return;
  }

  // Un événement tardif d'un ancien abonnement terminé n'écrase pas un abonnement en cours.
  const { data: current } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id, status")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  if (
    current &&
    current.stripe_subscription_id !== s.stripeSubscriptionId &&
    subscriptionGrantsAccess(current.status as SubscriptionStatus) &&
    !subscriptionGrantsAccess(s.status)
  ) {
    return;
  }

  // Prix au mois ou à l'année de la formule (ADR 0200).
  const { data: monthlyPlan } = s.lookupKey
    ? await admin.from("plans").select("code").eq("stripe_lookup_key", s.lookupKey).maybeSingle()
    : { data: null };
  const { data: annualPlan } =
    s.lookupKey && !monthlyPlan
      ? await admin
          .from("plans")
          .select("code")
          .eq("stripe_lookup_key_annuel", s.lookupKey)
          .maybeSingle()
      : { data: null };
  const plan = monthlyPlan ?? annualPlan;

  const { error } = await admin.from("subscriptions").upsert(
    {
      artisan_id: artisanId,
      plan_code: plan?.code ?? null,
      stripe_customer_id: s.stripeCustomerId,
      stripe_subscription_id: s.stripeSubscriptionId,
      status: s.status,
      current_period_end: s.currentPeriodEnd,
      trial_end: s.trialEnd,
      cancel_at_period_end: s.cancelAtPeriodEnd,
      cancel_at: s.cancelAt,
      ended_at: s.endedAt,
      periodicite: s.period ?? (annualPlan ? "annuel" : "mensuel"),
      // Engagement d'un an (ADR 0383) : version de la case, posée en métadonnée au paiement.
      engagement_version: s.engagementVersion,
      // Nouvel abonnement (après un arrêt) : l'essai et la demande d'arrêt repartent de zéro.
      ...(current && current.stripe_subscription_id !== s.stripeSubscriptionId
        ? {
            essai_demarre_le: null,
            arret_demande_le: null,
            arret_effet_le: null,
            motif_arret: null,
          }
        : {}),
    },
    { onConflict: "artisan_id" },
  );
  if (error) throw error;
  await admin
    .from("artisans")
    .update({ stripe_customer_id: s.stripeCustomerId })
    .eq("id", artisanId)
    .is("stripe_customer_id", null);
}
