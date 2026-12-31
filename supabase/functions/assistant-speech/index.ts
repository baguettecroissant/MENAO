// Edge Function assistant-speech (F-494, ADR 0655) : l'assistante répond à voix haute dans l'espace de
// l'artisan, avec la voix choisie, la même qu'au téléphone. Comprise dès Premium, dans la limite des
// minutes du mois (compteur à part de celui des appels) ; au-delà, la réponse reste écrite.
// - { etat: true } : la formule comprend-elle la voix, et reste-t-il des minutes ?
// - { texte, format: "pcm" } : le son au fil de l'eau (site) ; "mp3" : un fichier (application).
// Ni le texte ni le son ne sont conservés ; journal : durée seule.
import { secretaryVoice } from "../../../packages/core/src/secretary-voice.ts";
import {
  pcm16Bytes,
  resampler,
  SPEECH_MAX_LENGTH,
  SPEECH_RATE,
  speechSeconds,
} from "../../../packages/core/src/speech.ts";
import { logAiRuns, withinHourlyLimits } from "../_shared/ai.ts";
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { soundBody, speakFile, speakLive, speechModel } from "../_shared/speech.ts";

/** Une conversation dit une réponse toutes les dix secondes au plus. */
const MAX_PER_HOUR_USER = 400;
const MAX_PER_HOUR_IP = 1500;

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

Deno.serve(
  withCors(async (req) => {
    // Réveil, pendant qu'il parle : rien n'est lu.
    if (req.method === "GET") return new Response(null, { status: 204 });
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);
    const artisanId = await teamArtisanId(admin, user.id);
    if (!artisanId) return json({ status: "forbidden" }, 403);

    const body = (await req.json().catch(() => null)) as {
      etat?: unknown;
      texte?: unknown;
      format?: unknown;
    } | null;
    const asking = body?.etat === true;
    const text = typeof body?.texte === "string" ? body.texte.trim() : "";
    if (!asking && (!text || text.length > SPEECH_MAX_LENGTH)) {
      return json({ status: "invalid" }, 400);
    }

    // Ensemble : chaque dixième de seconde s'entend.
    const [{ data, error }, allowed] = await Promise.all([
      admin.rpc("assistant_voice_state", { p_artisan_id: artisanId }),
      asking ||
        withinHourlyLimits(
          admin,
          "assistant-speech",
          user.id,
          req,
          MAX_PER_HOUR_USER,
          MAX_PER_HOUR_IP,
        ),
    ]);
    const state = data as { incluses?: number; restantes?: number; voix?: string } | null;
    if (error || !state) {
      console.error("assistant-speech : droits illisibles", error?.code ?? "");
      return json({ status: "unavailable" }, 503);
    }
    if (!state.incluses) return json({ status: "non_inclus" }, 403);
    if (!state.restantes) return json({ status: "minutes_epuisees" }, 403);
    if (asking) return json({ status: "ok" });
    if (!allowed) return json({ status: "rate_limited" }, 429);

    const { voiceId } = secretaryVoice(state.voix);
    const started = Date.now();
    const seconds = speechSeconds(text);
    const log = (outcome: "ok" | "erreur") =>
      logAiRuns(admin, [
        {
          function_name: "assistant-speech",
          model: speechModel(),
          outcome,
          latency_ms: Date.now() - started,
          audio_seconds: outcome === "ok" ? seconds : 0,
        },
      ]);
    // Le son est là : son temps se compte, même s'il lui coupe la parole (il est déjà fabriqué).
    const counted = async () => {
      const [{ error: refused }] = await Promise.all([
        admin.rpc("assistant_voice_spend", { p_artisan_id: artisanId, p_seconds: seconds }),
        log("ok"),
      ]);
      if (refused) console.error("assistant-speech : minutes non comptées", refused.code);
    };
    const stop = new AbortController();
    try {
      if (body?.format === "mp3") {
        const file = await speakFile(text, voiceId);
        await counted();
        return new Response(file, { headers: { "Content-Type": "audio/mpeg" } });
      }
      const sound = await speakLive(text, voiceId, stop.signal);
      // Sans attendre : la voix part tout de suite.
      const counting = counted();
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(counting);
      return new Response(soundBody(sound, stop, resampler(SPEECH_RATE, SPEECH_RATE), pcm16Bytes), {
        headers: { "Content-Type": "application/octet-stream" },
      });
    } catch (error) {
      stop.abort();
      console.error("assistant-speech : pas de son", error instanceof Error ? error.message : "");
      await log("erreur");
      return json({ status: "unavailable" }, 503);
    }
  }),
);
