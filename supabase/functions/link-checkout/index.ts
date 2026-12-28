// Edge Function link-checkout (F-298, lot 113, ADR 0491) : paiement par carte de la somme due
// maintenant, depuis le lien du devis du client du carnet, sans compte ni session. Le jeton du
// lien est le seul droit : public.client_start_link_payment (clé serveur) le vérifie, choisit la
// somme (la plus ancienne due) et en calcule le montant ; la page n'envoie que le jeton. Stripe
// Checkout est créé directement sur le compte Stripe de l'artisan (charge directe, ADR 0011),
// sans commission ni application_fee (CLAUDE.md règle 12), avec une clé d'idempotence par
// paiement préparé. Métadonnées lues par stripe-webhook : celles de deposit-checkout (devis,
// tranche, avenant) ; pour une situation, menao_kind « situation » et menao_invoice_id ; pour la
// retenue de garantie (lot 114), menao_kind « retenue ».
// Fonction à part de deposit-checkout : ni utilisateur ni auth.uid(), droits et limites propres.
// Aucune donnée personnelle ni jeton journalisés.
// Paiement en 2, 3 ou 4 fois (F-447, ADR 0609) : `installments: true`, Alma seul, si l'artisan
// l'accepte et si la somme est entre 50 et 5 000 €.
import { adminClient, json } from "../_shared/artisan.ts";
import {
  INSTALLMENTS_REFUSED,
  installmentsAllowed,
  paymentChoice,
} from "../_shared/installments.ts";
import { paymentsClosed, paymentsOpen } from "../_shared/launch.ts";
import { logStripeError, returnOrigin, stripeClient } from "../_shared/stripe.ts";

const TOKEN = /^[0-9a-f]{64}$/;
const LABELS: Record<string, string> = {
  acompte: "Acompte",
  demarrage: "Paiement au démarrage",
  solde: "Solde",
  acompte_avenant: "Acompte avenant",
  situation: "Situation",
  // Lot 114 (ADR 0492) : retenue de garantie réclamée à l'échéance, sans nouvelle facture.
  retenue: "Retenue de garantie",
};

type Started = {
  ref: string;
  kind: string;
  quote_id: string;
  amendment_id?: string | null;
  avenant?: number | null;
  invoice_id?: string;
  invoice_numero?: string;
  situation?: number | null;
  amount_cents: number;
  stripe_account_id: string;
  previous_session_id: string | null;
  numero: string;
  client_email: string | null;
  artisan_user_id: string;
};

/** Empreinte du jeton (limite de débit) : le jeton lui-même n'est jamais conservé. */
async function tokenKey(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const body = (await req.json().catch(() => null)) as {
    token?: unknown;
    origin?: unknown;
    installments?: unknown;
  } | null;
  const installments = body?.installments === true;
  const token = typeof body?.token === "string" ? body.token : "";
  if (!TOKEN.test(token)) return json({ status: "invalid" }, 400);

  const admin = adminClient();
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `link-checkout:${await tokenKey(token)}`,
    p_max: 20,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const { data: start, error } = await admin.rpc("client_start_link_payment", { p_token: token });
  if (error) {
    return error.code === "22023"
      ? json({ status: "refused", message: error.message }, 409)
      : json({ status: "forbidden" }, 403);
  }
  const started = start as Started;
  // Paiements fermés jusqu'au lancement (ADR 0387), sauf comptes de démonstration (ADR 0456) :
  // ici, l'artisan payé est le compte de démonstration.
  if (!paymentsOpen) {
    const { data: artisanUser } = await admin.auth.admin.getUserById(started.artisan_user_id);
    if (artisanUser.user?.app_metadata?.demo !== true) return paymentsClosed();
  }
  const stripeAccount = started.stripe_account_id;
  const situation = started.kind === "situation";
  if (installments && !(await installmentsAllowed(admin, started.quote_id, started.amount_cents))) {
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
    const label = situation
      ? `${LABELS.situation} n° ${started.situation ?? 1} · facture ${started.invoice_numero ?? ""}`
      : started.kind === "acompte_avenant"
        ? `${LABELS.acompte_avenant} n° ${started.avenant ?? ""} du devis ${started.numero}`
        : `${LABELS[started.kind] ?? LABELS.solde} du devis ${started.numero}`;
    const metadata: Record<string, string> = {
      menao_quote_id: started.quote_id,
      menao_kind: started.kind,
      menao_source: "lien",
      ...(started.amendment_id ? { menao_amendment_id: started.amendment_id } : {}),
      ...(situation && started.invoice_id ? { menao_invoice_id: started.invoice_id } : {}),
    };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        locale: "fr",
        // Toujours en euros, le montant dû (F-262).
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
        success_url: `${origin}/devis/${token}/merci?ref=${started.ref}`,
        cancel_url: `${origin}/devis/${token}`,
      },
      {
        stripeAccount,
        // Une session par paiement préparé, par montant et par façon de payer : un double clic
        // n'en ouvre qu'une.
        idempotencyKey: `link-checkout:${started.ref}:${started.amount_cents}:${started.previous_session_id ?? ""}${installments ? ":fois" : ":une"}`,
      },
    );
    const { error: updateError } = await admin
      .from(situation ? "invoice_payments" : "payments")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", started.ref)
      .eq("status", "en_attente");
    if (updateError) throw new Error(updateError.message);
    return json({ status: "ok", url: session.url });
  } catch (e) {
    logStripeError("link-checkout", e);
    return json({ status: "unavailable" }, 503);
  }
});
