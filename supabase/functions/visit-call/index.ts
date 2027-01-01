// Edge Function visit-call (F-508, ADR 0667) : appel de confirmation d'une visite.
// - « POST » de l'artisan (jeton, patron ou chef d'équipe) : il a touché « Faire appeler ». La base
//   vérifie formule, horaires, numéro, limites, et réserve l'appel (`visit_call_start`) ; l'appel part
//   aussitôt par Vapi, un seul à la fois. Aucun appel ne part sans ce geste.
// - « POST ?appel=<id> » de Vapi (secret partagé, en temps constant) : réponse du client pendant
//   l'appel, puis fin de l'appel. L'identifiant vient de l'adresse que nous avons donnée à Vapi.
// Ni son ni conversation gardés. Aucune donnée personnelle dans les journaux.
import {
  parseVisitCallAnswer,
  visitCallBody,
  visitCallEnd,
  visitCallRefusal,
} from "../../../packages/core/src/visit-call.ts";
import { secretaryVoice, SPEECH_PATH } from "../../../packages/core/src/secretary-voice.ts";
import {
  parseVoiceToolCalls,
  sameSecret,
  signSpeechUrl,
  voiceCallSeconds,
} from "../../../packages/core/src/voice-assistant.ts";
import { adminClient, isSalesDemo, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Admin = ReturnType<typeof adminClient>;

/** La voix reste disponible le temps de l'appel, avec de la marge. */
const VOICE_MINUTES = 10;

type Started = {
  statut?: string;
  id?: string;
  telephone?: string;
  debut?: string;
  vapi_phone_number_id?: string;
  entreprise?: string | null;
  nom_prononce?: string | null;
  voix?: string;
};

async function finish(admin: Admin, id: string, status: string, seconds: number | null) {
  const { error } = await admin.rpc("visit_call_finish", {
    p_id: id,
    p_status: status,
    p_seconds: seconds,
  });
  if (error) console.error("visit-call : fin non notée", error.code);
}

const launch = withCors(async (req) => {
  const admin = adminClient();
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data } = token ? await admin.auth.getUser(token) : { data: null };
  const user = data?.user;
  if (!user || user.is_anonymous) return json({ status: "forbidden" }, 401);
  const body = (await req.json().catch(() => null)) as { appointmentId?: unknown } | null;
  const appointmentId = body?.appointmentId;
  if (typeof appointmentId !== "string" || !UUID.test(appointmentId))
    return json({ status: "indisponible" }, 400);
  // Démonstration (ADR 0639) : aucun vrai appel.
  if (isSalesDemo(user)) return json({ status: "demonstration" });
  const artisanId = await teamArtisanId(admin, user.id, { managers: true });
  if (!artisanId) return json({ status: "forbidden" }, 403);
  const key = env("VAPI_PRIVATE_KEY");
  const secret = env("VAPI_SERVER_SECRET");
  if (!key || !secret) return json({ status: "indisponible" });

  const { data: started, error } = await admin.rpc("visit_call_start", {
    p_artisan_id: artisanId,
    p_user_id: user.id,
    p_appointment_id: appointmentId,
  });
  const call = (started ?? {}) as Started;
  if (error) console.error("visit-call : appel non réservé", error.code);
  if (error || call.statut !== "ok" || !call.id || !call.telephone || !call.debut)
    return json({ status: visitCallRefusal(call.statut) });

  const now = new Date();
  const serverUrl = new URL("/functions/v1/visit-call", env("SUPABASE_URL"));
  serverUrl.searchParams.set("appel", call.id);
  const response = await fetch("https://api.vapi.ai/call", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(
      visitCallBody({
        phoneNumberId: call.vapi_phone_number_id ?? "",
        phone: call.telephone,
        serverUrl: serverUrl.href,
        serverSecret: secret,
        voice: call.voix,
        speechUrl: await signSpeechUrl(
          secret,
          env("SUPABASE_URL"),
          SPEECH_PATH,
          secretaryVoice(call.voix).key,
          now.getTime() + VOICE_MINUTES * 60_000,
        ),
        company: call.entreprise ?? "",
        spokenName: call.nom_prononce,
        startsAt: new Date(call.debut),
        now,
      }),
    ),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response?.ok) {
    console.error("visit-call : appel non lancé", response?.status ?? "réseau");
    // Sans réponse de Vapi, l'appel a pu partir : il reste « en cours » et s'éteint tout seul.
    if (response) await finish(admin, call.id, "echec", 0);
    return json({ status: "indisponible" });
  }
  await response.body?.cancel();
  console.info("visit-call : appel lancé");
  return json({ status: "ok" });
});

async function fromVapi(req: Request, id: string): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { message?: { type?: unknown } } | null;
  const message = body?.message;
  const admin = adminClient();
  if (message?.type === "tool-calls") {
    const results = [];
    for (const call of parseVoiceToolCalls(message)) {
      if (call.name === "ne_plus_appeler") {
        const { error } = await admin.rpc("visit_call_refuse", { p_id: id });
        results.push({
          toolCallId: call.id,
          result: error ? "Non noté. Dis que l'entreprise est prévenue." : "C'est noté.",
        });
        continue;
      }
      const answer = call.name === "reponse_visite" ? parseVisitCallAnswer(call.args) : null;
      if (!answer) {
        results.push({ toolCallId: call.id, error: "Réponse inconnue." });
        continue;
      }
      const { data, error } = await admin.rpc("visit_call_answer", {
        p_id: id,
        p_answer: answer.answer,
        p_note: answer.note,
      });
      if (error) console.error("visit-call : réponse non notée", error.code);
      results.push(
        data === true
          ? { toolCallId: call.id, result: "C'est noté. Conclus en une phrase, puis au revoir." }
          : {
              toolCallId: call.id,
              error: "Non noté. Dis que l'entreprise va rappeler, puis au revoir.",
            },
      );
    }
    return json({ results });
  }
  if (message?.type === "end-of-call-report") {
    const seconds = voiceCallSeconds(message);
    const status = visitCallEnd((message as { endedReason?: unknown }).endedReason);
    await finish(admin, id, status, seconds === null ? null : Math.round(seconds));
  }
  return json({});
}

Deno.serve((req) => {
  const id = new URL(req.url).searchParams.get("appel");
  if (id === null) {
    return req.method === "POST" || req.method === "OPTIONS"
      ? launch(req)
      : new Response(null, { status: 405 });
  }
  const secret = env("VAPI_SERVER_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-vapi-secret") ?? "", secret) || !UUID.test(id))
    return json({ status: "forbidden" }, 401);
  return fromVapi(req, id);
});
