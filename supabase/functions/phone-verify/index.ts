// Edge Function phone-verify (lot 117, F-309, ADR 0501) : code SMS qui vérifie le téléphone du
// particulier avant son premier envoi de demande (interrupteur de l'équipe, allumé).
// - Corps : { phone } (06 ou 07, avec ou sans indicatif), jeton du particulier connecté.
// - phone_verification_start (clé serveur) décide de tout : portable français seulement, compte
//   confirmé, un code par minute, 3 codes par numéro et 5 par compte sur 24 heures ; il crée le
//   code (empreinte seulement en base) et le renvoie pour le SMS, ou null si le numéro est déjà
//   vérifié pour ce compte. Le particulier saisit ensuite le code (verify_phone_code).
// - SMS par Brevo (NotificationProvider, règle 14). Sans compte Brevo branché (local, CI), aucun
//   code n'est créé : réponse « sms_indisponible », comme les autres SMS qui ne partent pas.
// Réponses JSON : { status: "envoye" | "deja_verifie", phone } ; erreurs { error, code? } (400
// numero_invalide | attendre | trop_de_codes, 403, 429, 503 sms_indisponible).
// Jamais le numéro ni le code dans les journaux (CLAUDE.md règle 11).
import { createClient } from "@supabase/supabase-js";
import { phoneToE164 } from "../../../packages/core/src/secretary-line.ts";
import { phoneCodeSms } from "../../../packages/emails/src/sms.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { smsProvider } from "../_shared/notifications.ts";

const SMS_UNAVAILABLE = {
  error: "L'envoi du code par SMS est indisponible pour le moment. Réessayez un peu plus tard.",
  code: "sms_indisponible",
};

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const authorization = req.headers.get("Authorization") ?? "";
    if (!/^Bearer\s+\S+$/i.test(authorization)) {
      return json({ error: "Connectez-vous pour vérifier votre numéro." }, 401);
    }
    const body = (await req.json().catch(() => null)) as { phone?: unknown } | null;
    // Numéro au format international (+33…) ; un numéro illisible est refusé par la base.
    const phone = phoneToE164(body?.phone);

    // Client au nom de l'utilisateur : son jeton est vérifié par Supabase Auth.
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: user } = await supabase.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (!user.user) return json({ error: "Connectez-vous pour vérifier votre numéro." }, 401);

    const admin = adminClient();
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `phone-verify:${user.user.id}`,
      p_max: 20,
      p_window_seconds: 3600,
    });
    if (allowed !== true) {
      return json(
        { error: "Trop de demandes : réessayez dans un moment.", code: "trop_de_codes" },
        429,
      );
    }
    // Comme les autres SMS : rien n'est réservé en base si aucun SMS ne peut partir.
    const provider = smsProvider();
    if (!provider) return json(SMS_UNAVAILABLE, 503);

    const { data: code, error } = await admin.rpc("phone_verification_start", {
      p_user: user.user.id,
      p_phone: phone,
    });
    if (error) {
      if (error.code === "22023") return json({ error: error.message, code: error.hint }, 400);
      if (error.code === "42501") return json({ error: error.message }, 403);
      console.error("phone-verify : code non créé", error.code);
      return json(SMS_UNAVAILABLE, 503);
    }
    if (code === null) return json({ status: "deja_verifie", phone });
    if (typeof code !== "string" || !phone) return json(SMS_UNAVAILABLE, 503);

    const sent = await provider.sendSms({
      to: phone,
      text: phoneCodeSms(code),
      tag: "verification-telephone",
    });
    if (!sent.ok) {
      // Code d'erreur du fournisseur seulement (jamais le numéro ni le code).
      console.error("phone-verify : SMS non envoyé", sent.error);
      return json(
        {
          error: "Le SMS n'a pas pu partir. Réessayez dans une minute.",
          code: "sms_indisponible",
        },
        503,
      );
    }
    return json({ status: "envoye", phone });
  }),
);
