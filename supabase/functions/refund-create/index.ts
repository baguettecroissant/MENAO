// Edge Function refund-create (lot 112 F2, F-296, ADR 0489) : « Rembourser par carte » le
// trop-perçu d'un avoir émis après un avenant en moins. Remboursement Stripe sur le compte connecté
// de l'artisan (charge directe, ADR 0011), sans application_fee ni frais MENAO : MENAO ne prend
// jamais d'argent sur les chantiers (CLAUDE.md règle 12).
// - artisan_start_refund, appelée au nom de l'utilisateur, décide de l'accès (responsable de
//   l'entreprise seulement) et répartit le montant sur les paiements par carte du chantier ;
// - un remboursement Stripe par paiement, avec une clé d'idempotence `<avoir>:<paiement>` : un
//   nouvel essai après une coupure ne rembourse jamais deux fois ;
// - record_refund (service seulement) marque l'avoir remboursé.
// Corps : { invoiceId }. Réponses JSON { status } : ok | invalid | forbidden | refused (+ message)
// | rate_limited | unavailable | unrecorded. Aucune donnée personnelle journalisée.
// TODO(legal) : délai de remboursement d'un trop-perçu au client, à faire confirmer.
import { createClient } from "@supabase/supabase-js";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { logStripeError, stripeClient } from "../_shared/stripe.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Started = {
  invoice_id: string;
  numero: string;
  amount_cents: number;
  stripe_account_id: string;
  refunds: { payment_intent_id: string; amount_cents: number }[];
};

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const authorization = req.headers.get("Authorization") ?? "";
    if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as { invoiceId?: unknown } | null;
    const invoiceId = typeof body?.invoiceId === "string" ? body.invoiceId : "";
    if (!UUID.test(invoiceId)) return json({ status: "invalid" }, 400);

    const admin = adminClient();
    const { data: user } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (!user.user) return json({ status: "forbidden" }, 401);
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `refund-create:${user.user.id}`,
      p_max: 10,
      p_window_seconds: 3600,
    });
    if (allowed !== true) return json({ status: "rate_limited" }, 429);

    // Client au nom de l'utilisateur : auth.uid() et ses droits s'appliquent en base.
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: start, error } = await supabase.rpc("artisan_start_refund", {
      p_invoice_id: invoiceId,
    });
    if (error) {
      return error.code === "22023"
        ? json({ status: "refused", message: error.message }, 409)
        : json({ status: "forbidden" }, 403);
    }
    const started = start as Started;
    if (!started?.stripe_account_id || !Array.isArray(started.refunds) || !started.refunds.length) {
      return json({ status: "refused" }, 409);
    }

    // Un remboursement par paiement par carte, sur le compte connecté de l'artisan.
    const done: { payment_intent_id: string; refund_id: string; amount_cents: number }[] = [];
    try {
      const stripe = stripeClient();
      for (const part of started.refunds) {
        // Déjà remboursé pour cet avoir (essai précédent, même au-delà des 24 h de la clé) : repris.
        const previous = await stripe.refunds.list(
          { payment_intent: part.payment_intent_id, limit: 100 },
          { stripeAccount: started.stripe_account_id },
        );
        const refund =
          previous.data.find(
            (r) =>
              r.metadata?.menao_invoice_id === invoiceId &&
              r.status !== "failed" &&
              r.status !== "canceled",
          ) ??
          (await stripe.refunds.create(
            {
              payment_intent: part.payment_intent_id,
              amount: part.amount_cents,
              metadata: { menao_invoice_id: invoiceId, menao_kind: "trop_percu_avenant" },
            },
            {
              stripeAccount: started.stripe_account_id,
              idempotencyKey: `${invoiceId}:${part.payment_intent_id}`,
            },
          ));
        if (refund.status === "failed" || refund.status === "canceled") {
          throw new Error(`remboursement ${refund.status}`);
        }
        done.push({
          payment_intent_id: part.payment_intent_id,
          refund_id: refund.id,
          amount_cents: refund.amount,
        });
      }
    } catch (e) {
      // Remboursements déjà faits : retrouvés tels quels au prochain essai (même clé).
      logStripeError("refund-create", e);
      return json({ status: "unavailable" }, 503);
    }

    const { data: outcome, error: recordError } = await admin.rpc("record_refund", {
      p_invoice_id: invoiceId,
      p_refunds: done,
    });
    if (recordError) {
      // Remboursé chez Stripe mais pas encore noté : un nouvel essai le note sans rembourser
      // à nouveau (clés d'idempotence).
      console.error("refund-create : remboursement non enregistré", recordError.code);
      return json({ status: "unrecorded" }, 500);
    }
    return json({ status: "ok", refund_status: "rembourse", outcome });
  }),
);
