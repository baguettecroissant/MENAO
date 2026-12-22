// Edge Function billing-checkout (F-15) : prépare l'abonnement de l'artisan connecté, dès le début
// de son dossier (ADR 0370). Web uniquement (CLAUDE.md règle 10). Engagement d'un an (ADR 0383) : la
// case d'engagement et les conditions de vente sont exigées ; leur acceptation est conservée avant
// la saisie. Le formulaire de Stripe s'affiche dans MENAO et n'enregistre que le moyen de paiement
// choisi, prélèvement ou carte (F-336, ADR 0519) ; stripe-webhook crée ensuite l'abonnement.
// Action « session » : relit le formulaire ouvert, pour l'afficher ou le recharger.
import {
  subscriptionGrantsAccess,
  type SubscriptionStatus,
} from "../../../packages/core/src/billing.ts";
import { subscriptionCheckoutOpen } from "../../../packages/core/src/connect.ts";
import {
  BILLING_PERIODS,
  SUBSCRIPTION_PAYMENT_METHODS,
  annualPriceCents,
  checkoutNotice,
  sepaDebitAllowed,
  type BillingPeriod,
  type SubscriptionPaymentMethod,
} from "../../../packages/core/src/plans.ts";
import {
  CGV_VERSION,
  TERM_CHECKBOX_TEXT,
  TERM_TEXT_VERSION,
} from "../../../packages/core/src/subscription-term.ts";
import { adminClient, currentArtisan, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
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
    moyen?: string;
    code?: string;
    plan?: string;
    periodicite?: string;
    engagement?: boolean;
    cgv?: boolean;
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
  // Case d'engagement distincte des conditions de vente (CGV, article 6) : les deux sont exigées.
  if (body.engagement !== true) return json({ status: "engagement_required" }, 400);
  if (body.cgv !== true) return json({ status: "cgv_required" }, 400);
  const period: BillingPeriod = (BILLING_PERIODS as readonly string[]).includes(
    body.periodicite ?? "",
  )
    ? (body.periodicite as BillingPeriod)
    : "mensuel";
  // Prélèvement par défaut : moins de frais, et rien à mettre à jour quand une carte expire.
  const method: SubscriptionPaymentMethod = (
    SUBSCRIPTION_PAYMENT_METHODS as readonly string[]
  ).includes(body.moyen ?? "")
    ? (body.moyen as SubscriptionPaymentMethod)
    : "prelevement";
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `billing-checkout:${user.id}`,
    p_max: 20,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const { data: plan } = await admin
    .from("plans")
    .select("code, stripe_lookup_key, stripe_lookup_key_annuel, prix_mensuel_ht_centimes, ouverte")
    .eq("code", body.plan ?? "")
    .maybeSingle();
  if (!plan?.ouverte) return json({ status: "plan_unavailable" }, 400);
  if (method === "prelevement" && !sepaDebitAllowed(plan.prix_mensuel_ht_centimes, period)) {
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
    const code = (body.code ?? "").trim().slice(0, 60);
    let promotionCode: string | null = null;
    if (code) {
      const codes = await stripe.promotionCodes.list({ code, active: true, limit: 1 });
      const found = codes.data[0];
      const reserved = found?.customer
        ? typeof found.customer === "string"
          ? found.customer
          : found.customer.id
        : null;
      if (!found || (reserved && reserved !== customerId)) {
        return json({ status: "code_invalid" }, 400);
      }
      promotionCode = found.id;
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

    // Preuve d'acceptation (date, heure, texte exact, version), puis les conditions de vente.
    const { error: proofError } = await admin.from("subscription_term_acceptances").insert({
      artisan_id: artisan.id,
      user_id: user.id,
      version: TERM_TEXT_VERSION,
      texte: TERM_CHECKBOX_TEXT,
      cgv_version: CGV_VERSION,
      plan_code: plan.code,
      periodicite: period,
    });
    if (proofError) throw proofError;
    const { error: legalError } = await admin
      .from("legal_acceptances")
      .upsert(
        { user_id: user.id, document: "cgv_artisan", version: CGV_VERSION },
        { onConflict: "user_id,document,version", ignoreDuplicates: true },
      );
    if (legalError) throw legalError;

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
        engagement_version: TERM_TEXT_VERSION,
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
