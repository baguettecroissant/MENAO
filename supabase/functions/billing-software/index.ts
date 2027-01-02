// Edge Function billing-software (F-515, ADR 0674) : abonnement au logiciel seul, au mois, sans essai
// ni engagement. Web uniquement (CLAUDE.md règle 10). Le formulaire de Stripe s'affiche dans MENAO ;
// le premier paiement ouvre l'espace (save_software_subscription), au retour de l'artisan comme par
// stripe-webhook s'il ferme la page. Actions : start, confirm, option, stop, resume, portal.
import Stripe from "stripe";
import {
  SOFTWARE_SUBSCRIPTION_KIND,
  softwareOptionChange,
} from "../../../packages/core/src/software-billing.ts";
import { adminClient, currentArtisan, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { paymentsClosed, paymentsOpenFor } from "../_shared/launch.ts";
import {
  openSoftwareSubscription,
  syncSoftwareSubscription,
} from "../_shared/software-subscription.ts";
import { logStripeError, returnOrigin, stripeClient } from "../_shared/stripe.ts";

const PLAN_PATH = "/pro/entreprise/formule";
const OPENING_PATH = "/logiciel/ouverture";

type Body = {
  action?: string;
  options?: unknown;
  option?: unknown;
  on?: unknown;
  session?: unknown;
  origin?: string;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const admin = adminClient();
  const ctx = await currentArtisan(req, admin);
  if (!ctx) return json({ status: "forbidden" }, 403);
  if (!paymentsOpenFor(ctx.user)) return paymentsClosed();
  const { user, artisan } = ctx;
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `billing-software:${user.id}`,
    p_max: 40,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const body = (await req.json().catch(() => ({}))) as Body;
  const stripe = stripeClient();
  try {
    if (body.action === "start") return await start();
    if (body.action === "confirm") return await confirm();
    if (body.action === "option") return await option();
    if (body.action === "stop") return await renew(false);
    if (body.action === "resume") return await renew(true);
    if (body.action === "portal") return await portal();
    return json({ status: "unavailable" }, 400);
  } catch (error) {
    // Carte refusée ou à authentifier : l'artisan peut en changer, ce n'est pas une panne.
    if (error instanceof Stripe.errors.StripeCardError)
      return json({ status: "card_refused" }, 402);
    logStripeError("billing-software", error);
    return json({ status: "unavailable" }, 503);
  }

  /** Formulaire de paiement : le logiciel et les options choisies, prélevés aujourd'hui. */
  async function start(): Promise<Response> {
    const publishableKey = env("STRIPE_PUBLISHABLE_KEY");
    if (!publishableKey) return json({ status: "unavailable" }, 503);
    const { data: state, error } = await admin.rpc("software_can_subscribe", {
      p_artisan_id: artisan.id,
    });
    if (error) throw error;
    if (state !== "ok") return json({ status: state }, 409);

    const { data: details } = await admin
      .from("artisans")
      .select("adresse_ligne, adresse_code_postal, adresse_commune")
      .eq("id", artisan.id)
      .single();
    // Adresse de l'entreprise : mention obligatoire de ses factures MENAO.
    const identity = {
      email: user.email,
      name: artisan.raison_sociale ?? undefined,
      address: {
        line1: details?.adresse_ligne ?? undefined,
        postal_code: details?.adresse_code_postal ?? undefined,
        city: details?.adresse_commune ?? undefined,
        country: "FR",
      },
    };
    let customer = artisan.stripe_customer_id;
    if (customer) {
      // Déjà payé, mais la confirmation s'est perdue : l'espace s'ouvre sans payer une seconde fois.
      const open = await openSoftwareSubscription(stripe, customer);
      if (open && ["active", "trialing", "past_due"].includes(open.status)) {
        await syncSoftwareSubscription(admin, stripe, open.id);
        return json({ status: "already_subscribed" }, 409);
      }
      await stripe.customers.update(customer, identity);
      // Un seul formulaire ouvert à la fois : deux onglets ne paient pas deux fois.
      const sessions = await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 });
      for (const session of sessions.data) {
        if (session.metadata?.menao_kind === SOFTWARE_SUBSCRIPTION_KIND) {
          await stripe.checkout.sessions.expire(session.id);
        }
      }
    } else {
      customer = (
        await stripe.customers.create({
          ...identity,
          preferred_locales: ["fr"],
          metadata: { artisan_id: artisan.id },
        })
      ).id;
      const { error: saveError } = await admin
        .from("artisans")
        .update({ stripe_customer_id: customer })
        .eq("id", artisan.id);
      if (saveError) throw saveError;
    }

    const chosen = Array.isArray(body.options) ? body.options.map(String) : [];
    const [{ data: plan }, { data: options }] = await Promise.all([
      admin.from("plans").select("stripe_lookup_key").eq("code", "logiciel").single(),
      admin
        .from("software_options")
        .select("code, stripe_lookup_key")
        .eq("ouverte", true)
        .order("ordre"),
    ]);
    const keys = [
      plan?.stripe_lookup_key as string,
      ...(options ?? [])
        .filter((o) => chosen.includes(o.code as string))
        .map((o) => o.stripe_lookup_key as string),
    ];
    const prices = await pricesOf(keys);
    if (!prices) return json({ status: "unavailable" }, 503);

    const taxRate = env("STRIPE_TAX_RATE_ID");
    const metadata = { menao_kind: SOFTWARE_SUBSCRIPTION_KIND, artisan_id: artisan.id };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      ui_mode: "embedded_page",
      customer,
      client_reference_id: artisan.id,
      line_items: prices.map((price) => ({ price, quantity: 1 })),
      allowed_payment_method_types: ["card"],
      // En euros, d'où qu'il paie : jamais de conversion proposée par Stripe.
      adaptive_pricing: { enabled: false },
      metadata,
      subscription_data: { metadata, ...(taxRate ? { default_tax_rates: [taxRate] } : {}) },
      branding_settings: {
        button_color: "#4869f6",
        border_style: "rounded",
        font_family: "inter",
      },
      locale: "fr",
      return_url: `${returnOrigin(body.origin)}${OPENING_PATH}?session={CHECKOUT_SESSION_ID}`,
    });
    return json({ status: "ok", clientSecret: session.client_secret, publishableKey });
  }

  /** Retour du paiement : l'espace s'ouvre sans attendre le webhook. */
  async function confirm(): Promise<Response> {
    const id = body.session;
    if (typeof id !== "string" || !/^cs_[A-Za-z0-9_]{8,200}$/.test(id)) {
      return json({ status: "session_expired" }, 404);
    }
    const session = await stripe.checkout.sessions.retrieve(id);
    const subscription =
      typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    if (
      session.metadata?.menao_kind !== SOFTWARE_SUBSCRIPTION_KIND ||
      session.metadata.artisan_id !== artisan.id ||
      session.status !== "complete" ||
      !subscription
    ) {
      return json({ status: "session_expired" }, 404);
    }
    await syncSoftwareSubscription(admin, stripe, subscription);
    return json({ status: "ok" });
  }

  /** L'abonnement en cours, tel que Stripe le connaît. */
  async function current() {
    const { data: access } = await admin
      .from("software_access")
      .select("stripe_subscription_id, options_fin")
      .eq("artisan_id", artisan.id)
      .maybeSingle();
    if (!access?.stripe_subscription_id) return null;
    const subscription = await syncSoftwareSubscription(
      admin,
      stripe,
      access.stripe_subscription_id as string,
    );
    if (!subscription || !["active", "trialing", "past_due"].includes(subscription.status)) {
      return null;
    }
    return { subscription, paid: (access.options_fin ?? {}) as Record<string, string> };
  }

  async function option(): Promise<Response> {
    const { data: wanted } = await admin
      .from("software_options")
      .select("code, stripe_lookup_key, ouverte")
      .eq("code", String(body.option ?? ""))
      .maybeSingle();
    if (!wanted || (body.on === true && !wanted.ouverte)) {
      return json({ status: "option_unavailable" }, 400);
    }
    const now = await current();
    if (!now) return json({ status: "no_subscription" }, 404);
    const key = wanted.stripe_lookup_key as string;
    const change = softwareOptionChange(
      now.subscription,
      { key, paidUntil: now.paid[wanted.code as string] ?? null },
      body.on === true,
      new Date(),
    );
    if (change.kind === "add") {
      // Un impayé se règle avant d'ajouter quoi que ce soit ; un abonnement arrêté se reprend d'abord.
      if (now.subscription.status === "past_due") return json({ status: "card_refused" }, 402);
      const prices = await pricesOf([key]);
      if (!prices) return json({ status: "unavailable" }, 503);
      await stripe.subscriptions.update(now.subscription.id, {
        items: prices.map((price) => ({ price, quantity: 1 })),
        proration_behavior: change.charge ? "always_invoice" : "none",
        payment_behavior: "error_if_incomplete",
      });
    } else if (change.kind === "remove") {
      await stripe.subscriptions.update(now.subscription.id, {
        items: [{ id: change.itemId, deleted: true }],
        proration_behavior: "none",
      });
    }
    await syncSoftwareSubscription(admin, stripe, now.subscription.id);
    return json({ status: "ok" });
  }

  /** Arrêter à la fin du mois payé, ou revenir sur cet arrêt. */
  async function renew(on: boolean): Promise<Response> {
    const now = await current();
    if (!now) return json({ status: "no_subscription" }, 404);
    await stripe.subscriptions.update(now.subscription.id, { cancel_at_period_end: !on });
    await syncSoftwareSubscription(admin, stripe, now.subscription.id);
    return json({ status: "ok" });
  }

  /** Carte et factures : portail de Stripe, sans changement de formule ni arrêt (dans MENAO). */
  async function portal(): Promise<Response> {
    if (!artisan.stripe_customer_id) return json({ status: "no_subscription" }, 404);
    const list = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
    const configuration = list.data.find((c) => c.metadata?.menao === "portail-logiciel");
    if (!configuration) {
      console.error("billing-software : portail du logiciel absent (pnpm stripe:setup)");
      return json({ status: "unavailable" }, 503);
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: artisan.stripe_customer_id,
      configuration: configuration.id,
      return_url: `${returnOrigin(body.origin)}${PLAN_PATH}`,
      locale: "fr",
    });
    return json({ status: "ok", url: session.url });
  }

  /** Prix Stripe de ces clés, dans l'ordre ; null s'il en manque un. */
  async function pricesOf(keys: string[]): Promise<string[] | null> {
    const found = await stripe.prices.list({ lookup_keys: keys, active: true, limit: 10 });
    const ids = keys.map((key) => found.data.find((price) => price.lookup_key === key)?.id);
    if (ids.every((id) => id !== undefined)) return ids;
    console.error(`billing-software : prix introuvable (${keys.join(", ")})`);
    return null;
  }
});
