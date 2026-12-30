// Edge Function secretary-line-check (F-275, ADR 0471) : vérifie le branchement de la ligne de
// l'artisan connecté (« Brancher ma ligne », étape 3). Patron ou chef d'équipe.
// Lance un court appel SORTANT Vapi depuis le numéro MENAO vers la ligne de l'artisan (API
// `POST https://api.vapi.ai/call`, assistante transitoire qui dit une phrase et raccroche). Si le
// renvoi est actif, l'appel revient sur le numéro MENAO par le renvoi : voice-assistant reçoit
// « assistant-request », la base marque la ligne vérifiée (`voice_secretary_resolve`) et
// l'appel n'est pas pris. L'écran relit `my_secretary_line()` pendant 60 s.
// Ligne branchée, formule, numéro MENAO et limite de 3 vérifications par heure : la base
// (`voice_secretary_line_check`). Sans clé Vapi ni numéro : « indisponible », sans planter.
// Aucune donnée personnelle dans les journaux.
import { secretaryCheckCallBody } from "../../../packages/core/src/secretary-forwarding.ts";
import { adminClient, json, teamArtisanId, isSalesDemo } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";

const STATUSES = ["non_inclus", "non_branchee", "indisponible", "trop"];

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);
    // Démonstration (ADR 0639) : aucun vrai appel.
    if (isSalesDemo(user)) return json({ status: "indisponible" }, 503);
    // Patron ou chef d'équipe (ADR 0241), comme les réglages de la secrétaire.
    const artisanId = await teamArtisanId(admin, user.id, { managers: true });
    if (!artisanId) return json({ status: "forbidden" }, 403);

    // Clé absente : rien n'est compté, l'écran propose l'aide d'un conseiller.
    const key = env("VAPI_PRIVATE_KEY");
    if (!key) return json({ status: "indisponible" }, 503);

    const { data, error } = await admin.rpc("voice_secretary_line_check", {
      p_artisan_id: artisanId,
    });
    if (error || !data || typeof data !== "object") {
      console.error("secretary-line-check : vérification illisible", error?.code ?? "");
      return json({ status: "indisponible" }, 503);
    }
    const check = data as { statut?: string; ligne?: string; vapi_phone_number_id?: string };
    if (check.statut !== "ok" || !check.ligne || !check.vapi_phone_number_id) {
      const status = STATUSES.includes(check.statut ?? "") ? check.statut : "indisponible";
      return json({ status }, status === "trop" ? 429 : 409);
    }

    const response = await fetch("https://api.vapi.ai/call", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(
        secretaryCheckCallBody({ phoneNumberId: check.vapi_phone_number_id, line: check.ligne }),
      ),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!response?.ok) {
      console.error("secretary-line-check : appel non lancé", response?.status ?? "réseau");
      return json({ status: "indisponible" }, 503);
    }
    console.info("secretary-line-check : appel de vérification lancé");
    return json({ status: "ok", startedAt: new Date().toISOString() });
  }),
);
