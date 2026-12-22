// Edge Function billing-checkout (F-15) : prépare l'abonnement de l'artisan connecté, dès le début
// de son dossier (ADR 0370). Web uniquement (CLAUDE.md règle 10). Engagement d'un an (ADR 0383) :
// le contrat signé (F-337, ADR 0520) est exigé et donne la formule, le rythme, le moyen de paiement
// et le code. Le formulaire de Stripe s'affiche dans MENAO et n'enregistre que le moyen de paiement
// choisi, prélèvement ou carte (F-336, ADR 0519) ; stripe-webhook crée ensuite l'abonnement.
// Action « session » : relit le formulaire ouvert, pour l'afficher ou le recharger.
import {
  subscriptionGrantsAccess,
  type SubscriptionStatus,
} from "../../../packages/core/src/billing.ts";
import { subscriptionCheckoutOpen } from "../../../packages/core/src/connect.ts";
import {
  annualPriceCents,
  checkoutNotice,
  sepaDebitAllowed,
} from "../../../packages/core/src/plans.ts";
import {
  contractStillValid,
  parseContractTerms,
} from "../../../packages/documents/src/subscription-contract.ts";
import { adminClient, currentArtisan, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { promotionCodeId } from "../_shared/promotion-code.ts";
import { logStripeError, returnOrigin, stripeClient } from "../_shared/stripe.ts";
import { SUBSCRIPTION_SETUP_KIND } from "../_shared/subscription-setup.ts";
import { paymentsClosed, paymentsOpenFor } from "../_shared/launch.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const admin = adminClient();
  const ctx = await currentArtisan(req, admin);
  if (!ctx) return json({ status: "forbidden" }, 403);
  // Paiements fermés jusqu'au lancement (ADR 0387), sauf comptes de démonstration (ADR 0456).
  if (!paymentsOpenFor(ctx.user)) return paymentsClosed();
  const { user, artisan } = ctx;
  // Sans attendre la validation (ADR 0370) : rien n'est prélevé pendant l'essai.
  if (!subscriptionCheckoutOpen(artisan.status)) return json({ status: "not_validated" }, 403);

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    session?: string;
    origin?: string;
  };
  if (body.action === "session") {
    const { data: ok } = await admin.rpc("consume_rate_limit", {
      p_key: `billing-session:${user.id}`,
      p_max: 60,
      p_window_seconds: 3600,
    });
    if (ok !== true) return json({ status: "rate_limited" }, 429);
    return await openSession(body.session, artisan.stripe_customer_id);
  }
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `billing-checkout:${user.id}`,
    p_max: 20,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  // Formule, rythme et moyen de paiement viennent du contrat signé, jamais du navigateur.
  const { data: contract } = await admin
    .from("subscription_contracts")
    .select("id, conditions, code_promo, template_version")
    .eq("artisan_id", artisan.id)
    .eq("status", "signe")
    .maybeSingle();
  const terms = parseContractTerms(contract?.conditions);
  if (!contract || !terms) return json({ status: "contract_missing" }, 409);
  const { period, method } = terms;
  const { data: plan } = await admin
    .from("plans")
    .select(
      "code, stripe_lookup_key, stripe_lookup_key_annuel, prix_mensuel_ht_centimes, prix_reference_ht_centimes, ouverte",
    )
    .eq("code", terms.planCode)
    .maybeSingle();
  if (!plan?.ouverte) return json({ status: "plan_unavailable" }, 400);
  if (
    !contractStillValid(terms, {
      monthlyCents: plan.prix_mensuel_ht_centimes,
      referenceCents: plan.prix_reference_ht_centimes,
    })
  ) {
    return json({ status: "contract_outdated" }, 409);
  }
  if (method === "prelevement" && !sepaDebitAllowed(terms.monthlyCents, period)) {
    return json({ status: "sepa_limit" }, 400);
  }

  const { data: existing } = await admin
    .from("subscriptions")
    .select("status")
    .eq("artisan_id", artisan.id)
    .maybeSingle();
  if (existing && subscriptionGrantsAccess(existing.status as SubscriptionStatus)) {
    return json({ status: "already_subscribed" }, 409);
  }

  try {
    const stripe = stripeClient();
    let customerId = artisan.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: artisan.raison_sociale ?? undefined,
        preferred_locales: ["fr"],
        metadata: { artisan_id: artisan.id },
      });
      customerId = customer.id;
      const { error } = await admin
        .from("artisans")
        .update({ stripe_customer_id: customerId })
        .eq("id", artisan.id);
      if (error) throw error;
    }

    const lookupKey = period === "annuel" ? plan.stripe_lookup_key_annuel : plan.stripe_lookup_key;
    const prices = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    const price = prices.data[0];
    if (!price) {
      console.error(`billing-checkout : prix introuvable (${lookupKey})`);
      return json({ status: "unavailable" }, 503);
    }
    // Code promotionnel : vérifié avant la saisie, appliqué à la création de l'abonnement.
    let promotionCode: string | null = null;
    if (contract.code_promo) {
      promotionCode = await promotionCodeId(stripe, contract.code_promo, customerId);
      if (!promotionCode) return json({ status: "code_invalid" }, 400);
    }
    const euros = (cents: number) =>
      new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0,
      }).format(cents / 100);
    const notice = checkoutNotice(period, {
      annualPrice: euros(annualPriceCents(plan.prix_mensuel_ht_centimes)),
      monthlyPrice: euros(plan.prix_mensuel_ht_centimes),
    });

    const origin = returnOrigin(body.origin);
    const session = await stripe.checkout.sessions.create({
      mode: "setup",
      ui_mode: "embedded_page",
      currency: "eur",
      customer: customerId,
      client_reference_id: artisan.id,
      allowed_payment_method_types: [method === "prelevement" ? "sepa_debit" : "card"],
      metadata: {
        menao_kind: SUBSCRIPTION_SETUP_KIND,
        artisan_id: artisan.id,
        price_id: price.id,
        periodicite: period,
        // Contrat signé : sa version vaut engagement d'un an.
        engagement_version: `contrat-${contract.template_version}`.slice(0, 40),
        contrat_id: contract.id,
        ...(promotionCode ? { promotion_code: promotionCode } : {}),
      },
      custom_text: { submit: { message: notice } },
      branding_settings: {
        button_color: "#4869f6",
        border_style: "rounded",
        font_family: "inter",
      },
      locale: "fr",
      return_url: `${origin}/pro/onboarding/formule?paiement=ok`,
    });
    return json({ status: "ok", session: session.id });
  } catch (error) {
    logStripeError("billing-checkout", error);
    return json({ status: "unavailable" }, 503);
  }
});

/** Formulaire encore ouvert de cet artisan : son secret et la clé publique, pour le navigateur. */
async function openSession(id: unknown, customerId: string | null): Promise<Response> {
  const publishableKey = env("STRIPE_PUBLISHABLE_KEY");
  if (typeof id !== "string" || !/^cs_[A-Za-z0-9_]{8,200}$/.test(id) || !customerId) {
    return json({ status: "session_expired" }, 404);
  }
  if (!publishableKey) return json({ status: "unavailable" }, 503);
  try {
    const session = await stripeClient().checkout.sessions.retrieve(id);
    const owner = typeof session.customer === "string" ? session.customer : session.customer?.id;
    if (owner !== customerId || session.metadata?.menao_kind !== SUBSCRIPTION_SETUP_KIND) {
      return json({ status: "session_expired" }, 404);
    }
    if (session.status === "complete") return json({ status: "ok", complete: true });
    if (session.status !== "open" || !session.client_secret) {
      return json({ status: "session_expired" }, 404);
    }
    return json({ status: "ok", clientSecret: session.client_secret, publishableKey });
  } catch (error) {
    logStripeError("billing-checkout", error);
    return json({ status: "unavailable" }, 503);
  }
}
