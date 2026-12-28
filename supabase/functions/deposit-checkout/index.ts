// Edge Function deposit-checkout (F-31, F-32, F-146) : paiement de l'acompte, du paiement prévu au
// démarrage des travaux, ou du solde une fois le chantier réceptionné, avec Stripe Checkout créé
// directement sur le compte Stripe de l'artisan (charge directe, ADR 0011). Aucune commission ni
// application_fee : MENAO ne prend jamais d'argent sur les chantiers (CLAUDE.md règle 12).
// particulier_start_deposit, particulier_start_demarrage et particulier_start_balance, appelées au
// nom du client, décident de l'accès et du montant (échéancier figé, solde calculé). Depuis l'application (`app: true`), la fin du paiement passe
// par la page de retour du site, qui rouvre l'application (ADR 0060). Aucune donnée personnelle
// journalisée. ADR 0023, 0029.
// Acompte d'un avenant signé (lot 112 F2, F-296, ADR 0489) : `{ amendmentId, app? }`,
// particulier_start_amendment_deposit décide de l'accès et du montant ; métadonnées
// menao_kind « acompte_avenant » et menao_amendment_id, lues par stripe-webhook.
// Retenue de garantie réclamée (F-308, ADR 0500) : `{ chantierId, kind: "retenue" }`,
// particulier_start_retention décide de l'accès et du montant ; menao_kind « retenue », enregistrée
// par stripe-webhook comme depuis le lien (lot 114), sans nouvelle facture.
// Paiement en 2, 3 ou 4 fois (F-447, ADR 0609) : `installments: true`, Alma seul, si l'artisan
// l'accepte et si la somme est entre 50 et 5 000 €.
import { createClient } from "@supabase/supabase-js";
import { appReturnUrl, type AppReturn } from "../../../packages/core/src/app-return.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { logStripeError, returnOrigin, stripeClient } from "../_shared/stripe.ts";
import {
  INSTALLMENTS_REFUSED,
  installmentsAllowed,
  paymentChoice,
} from "../_shared/installments.ts";
import { paymentsClosed, paymentsOpenFor } from "../_shared/launch.ts";

const LABELS = {
  acompte: "Acompte",
  demarrage: "Paiement au démarrage",
  solde: "Solde",
  acompte_avenant: "Acompte avenant",
  retenue: "Retenue de garantie",
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Started = {
  payment_id: string;
  quote_id?: string;
  amount_cents: number;
  stripe_account_id: string;
  previous_session_id: string | null;
  numero: string;
  client_email: string | null;
  /** Acompte d'avenant : chantier et numéro de l'avenant. */
  chantier_id?: string;
  avenant?: number;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ status: "forbidden" }, 401);

  const body = (await req.json().catch(() => null)) as {
    quoteId?: unknown;
    chantierId?: unknown;
    kind?: unknown;
    origin?: unknown;
    app?: unknown;
    amendmentId?: unknown;
    installments?: unknown;
  } | null;
  const installments = body?.installments === true;
  // Acompte : devis signé ; démarrage : travaux commencés ; solde : chantier réceptionné ;
  // acompte d'avenant : avenant signé (lot 112 F2).
  const amendmentId = typeof body?.amendmentId === "string" ? body.amendmentId : "";
  const onAmendment = UUID.test(amendmentId);
  const requestedChantier = typeof body?.chantierId === "string" ? body.chantierId : "";
  const onChantier = !onAmendment && UUID.test(requestedChantier);
  const kind: keyof typeof LABELS = onAmendment
    ? "acompte_avenant"
    : onChantier
      ? body?.kind === "demarrage"
        ? "demarrage"
        : body?.kind === "retenue"
          ? "retenue"
          : "solde"
      : "acompte";
  const requestedQuote = typeof body?.quoteId === "string" ? body.quoteId : "";
  if (!onAmendment && !onChantier && !UUID.test(requestedQuote)) {
    return json({ status: "invalid" }, 400);
  }

  // Client au nom de l'utilisateur : auth.uid() et ses droits s'appliquent en base.
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = adminClient();
  const { data: user } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (!user.user) return json({ status: "forbidden" }, 401);
  // Paiements fermés jusqu'au lancement (ADR 0387), sauf comptes de démonstration (ADR 0456).
  if (!paymentsOpenFor(user.user)) return paymentsClosed();
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `deposit-checkout:${user.user.id}`,
    p_max: 20,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const { data: start, error } =
    kind === "acompte_avenant"
      ? await supabase.rpc("particulier_start_amendment_deposit", { p_amendment_id: amendmentId })
      : kind === "solde"
        ? await supabase.rpc("particulier_start_balance", { p_chantier_id: requestedChantier })
        : kind === "demarrage"
          ? await supabase.rpc("particulier_start_demarrage", { p_chantier_id: requestedChantier })
          : kind === "retenue"
            ? await supabase.rpc("particulier_start_retention", {
                p_chantier_id: requestedChantier,
              })
            : await supabase.rpc("particulier_start_deposit", { p_quote_id: requestedQuote });
  if (error) {
    return error.code === "22023"
      ? json({ status: "refused", message: error.message }, 409)
      : json({ status: "forbidden" }, 403);
  }
  const started = start as Started;
  const stripeAccount = started.stripe_account_id;
  const quoteId = started.quote_id ?? requestedQuote;
  // Acompte d'avenant : retour sur le chantier (donné par la base).
  const chantierId = onAmendment ? (started.chantier_id ?? "") : requestedChantier;
  const toChantier = UUID.test(chantierId);
  if (installments && !(await installmentsAllowed(admin, quoteId, started.amount_cents))) {
    return json(INSTALLMENTS_REFUSED, 409);
  }

  try {
    const stripe = stripeClient();
    // Une seule session payable à la fois : l'ancienne est expirée avant d'en ouvrir une nouvelle.
    if (started.previous_session_id) {
      await stripe.checkout.sessions
        .expire(started.previous_session_id, {}, { stripeAccount })
        .catch(() => undefined);
    }
    const origin = returnOrigin(body?.origin);
    // Application : retour par la page du site qui rouvre l'écran d'origine (paiement ou abandon).
    const appTarget: Omit<AppReturn, "state"> | null =
      body?.app === true
        ? toChantier
          ? { screen: "chantier", id: chantierId }
          : { screen: "devis", id: quoteId }
        : null;
    const label =
      kind === "acompte_avenant"
        ? `${LABELS[kind]} n° ${started.avenant} du devis ${started.numero}`
        : `${LABELS[kind]} du devis ${started.numero}`;
    const metadata: Record<string, string> = {
      menao_quote_id: quoteId,
      menao_kind: kind,
      ...(onAmendment ? { menao_amendment_id: amendmentId } : {}),
    };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        locale: "fr",
        // Toujours en euros, le montant du devis (F-262) : sans cela, Stripe propose d'office la
        // devise du pays détecté, avec des frais de conversion pour le client.
        adaptive_pricing: { enabled: false },
        ...paymentChoice(installments),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "eur",
              unit_amount: started.amount_cents,
              product_data: { name: label },
            },
          },
        ],
        ...(started.client_email ? { customer_email: started.client_email } : {}),
        metadata,
        payment_intent_data: { description: label, metadata },
        success_url: appTarget
          ? appReturnUrl(origin, { ...appTarget, state: "paiement" })
          : toChantier
            ? `${origin}/mon-espace/chantiers/${chantierId}?paiement=termine`
            : `${origin}/mon-espace/devis/${quoteId}?paiement=termine`,
        cancel_url: appTarget
          ? appReturnUrl(origin, { ...appTarget, state: "annule" })
          : (kind === "acompte_avenant" || kind === "retenue") && toChantier
            ? `${origin}/mon-espace/chantiers/${chantierId}`
            : kind === "solde"
              ? `${origin}/mon-espace/chantiers/${chantierId}/solde`
              : kind === "demarrage"
                ? `${origin}/mon-espace/chantiers/${chantierId}/demarrage`
                : `${origin}/mon-espace/devis/${quoteId}/acompte`,
      },
      { stripeAccount },
    );
    const { error: updateError } = await admin
      .from("payments")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", started.payment_id)
      .eq("status", "en_attente");
    if (updateError) throw new Error(updateError.message);
    return json({ status: "ok", url: session.url });
  } catch (e) {
    logStripeError("deposit-checkout", e);
    return json({ status: "unavailable" }, 503);
  }
});
