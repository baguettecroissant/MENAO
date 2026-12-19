// Edge Function commercial-copilot (F-74, ADR 0223) : copilote des commerciaux de terrain, pour un
// prospect qu'ils suivent. Trois tâches :
// - « brief » : fiche de préparation de la visite, gardée en base (relue sans nouvel appel) ;
// - « message » : premier message ou relance (SMS, WhatsApp, e-mail, script d'appel), jamais
//   envoyé par MENAO : le commercial le relit et l'envoie depuis son téléphone ;
// - « report » : compte rendu d'une dictée (déjà transcrite par la fonction transcribe), à valider
//   par le commercial avant d'entrer dans son suivi.
// Et le simulateur d'entraînement (ADR 0224), sans prospect : « train » (réplique de l'artisan joué
// par l'IA) et « coach » (note sur 20 et conseils ; seule la note est gardée).
// Le suivi est vérifié par la base (fonctions appelées avec le jeton du commercial). Envoyés au
// modèle : données publiques de l'entreprise, notes et comptes rendus du commercial (e-mails et
// téléphones retirés) ; jamais le téléphone, l'adresse ni le SIRET du prospect, sauf l'adresse
// publique de l'établissement pour « Trouver le numéro » (ADR 0510). Journal : métriques seules
// (ai_runs).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  COPILOT_ACTIONS,
  COPILOT_CHANNELS,
  COPILOT_REPORT_MAX_LENGTH,
  COPILOT_REPORT_MIN_LENGTH,
  PROSPECT_DEMAND_DAYS,
  PROSPECT_DEMAND_RADIUS_KM,
  prospectTradeCodes,
  normalizeTrainingHistory,
  trainingTurnCount,
  TRAINING_MAX_TURNS,
  TRAINING_MESSAGE_MAX_LENGTH,
  TRAINING_MIN_TURNS_FOR_REVIEW,
  TRAINING_PERSONAS,
  type ProspectDemand,
  type StoredCopilotBrief,
} from "../../../packages/core/src/commercial-copilot.ts";
import { scrubPersonalData } from "../../../packages/core/src/project.ts";
import { llmConfig, logAiRuns, quoteModel, type AiRun } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import {
  generateBrief,
  generateMessage,
  generateReport,
  VIOLATION_LABELS,
  type CopilotContext,
} from "./copilot.ts";
import { findPhone, objection, voiceEnd, voiceStart, weekly } from "./coach.ts";
import { commercialGuideText } from "./knowledge.ts";
import { detectedBreaches, personaReply, reviewTraining } from "./training.ts";

/** Une journée chargée : une quinzaine de prospects, chacun avec fiche, message et compte rendu. */
const MAX_PER_DAY_USER = 80;
/** Plafond de dépense, tous commerciaux confondus. */
const MAX_PER_HOUR = 600;
/** Entraînement : une dizaine de séances par jour (12 répliques et une note chacune). */
const MAX_TRAINING_PER_DAY_USER = 150;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** Le guide ne change qu'au déploiement : mis en texte une fois par instance. */
const GUIDE = commercialGuideText();

/** Date, heure et jour de la semaine à Paris. */
function parisNow(at = new Date()): { date: string; time: string; weekday: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const weekday = WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "";
  return { date, time: `${parts.hour}:${parts.minute}`, weekday };
}

/** Tâche terminée après la réponse (Supabase Edge Runtime) ; attendue ailleurs. */
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;
function afterResponse(task: Promise<unknown>): Promise<unknown> | undefined {
  if (typeof EdgeRuntime === "undefined") return task;
  EdgeRuntime.waitUntil(task);
}

async function withinLimits(
  admin: SupabaseClient,
  userId: string,
  scope: "copilote" | "entrainement" = "copilote",
) {
  const perUser =
    scope === "copilote"
      ? ([`commercial-copilot:user:${userId}`, MAX_PER_DAY_USER, 86_400] as const)
      : ([`commercial-training:user:${userId}`, MAX_TRAINING_PER_DAY_USER, 86_400] as const);
  const results = await Promise.all(
    [perUser, ["commercial-copilot:all", MAX_PER_HOUR, 3600] as const].map(([key, max, seconds]) =>
      admin.rpc("consume_rate_limit", { p_key: key, p_max: max, p_window_seconds: seconds }),
    ),
  );
  return results.every(({ data }) => data === true);
}

/**
 * Simulateur d'entraînement : commercial actif seulement (sa fiche est lisible avec son jeton).
 * L'échange vient du navigateur et n'est jamais conservé ; seule la note d'une séance l'est.
 */
async function training(
  admin: SupabaseClient,
  asUser: SupabaseClient,
  userId: string,
  body: {
    action?: unknown;
    persona?: unknown;
    history?: unknown;
    message?: unknown;
    candidateId?: unknown;
  },
): Promise<Response> {
  const persona = TRAINING_PERSONAS.find((p) => p === body.persona);
  const history = normalizeTrainingHistory(body.history);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const turns = trainingTurnCount(history);
  if (
    !persona ||
    (body.action === "train" &&
      (!message || message.length > TRAINING_MESSAGE_MAX_LENGTH || turns >= TRAINING_MAX_TURNS)) ||
    (body.action === "coach" && turns < TRAINING_MIN_TURNS_FOR_REVIEW)
  ) {
    return json({ status: "invalid" }, 400);
  }
  // Test de vente en entretien (ADR 0380) : un administrateur fait passer le simulateur à un
  // candidat, sans compte ; la base vérifie le rôle et renvoie le prénom du candidat.
  const candidateId =
    typeof body.candidateId === "string" && UUID.test(body.candidateId) ? body.candidateId : null;
  let candidateName: string | null = null;
  if (body.candidateId !== undefined && !candidateId) return json({ status: "invalid" }, 400);
  if (candidateId) {
    const { data, error } = await asUser.rpc("admin_candidate_test_context", { p_id: candidateId });
    if (error) return json({ status: "forbidden" }, 403);
    candidateName = typeof data === "string" ? data : null;
  } else {
    const { data: me } = await asUser
      .from("commercials")
      .select("status")
      .eq("user_id", userId)
      .maybeSingle();
    if (me?.status !== "actif") return json({ status: "forbidden" }, 403);
  }
  if (!(await withinLimits(admin, userId, "entrainement"))) {
    return json({ status: "rate_limited" }, 429);
  }
  const llm = llmConfig();
  if (!llm) return json({ status: "unavailable" }, 503);

  const run: AiRun = {
    function_name: "commercial-copilot",
    model: env("AI_COMMERCIAL_COPILOT_MODEL") || llm.primary,
    outcome: "erreur",
    latency_ms: 0,
  };
  let response: Response;
  if (body.action === "train") {
    const reply = await personaReply(llm, persona, history, scrubPersonalData(message), run);
    response = reply ? json({ status: "ok", ...reply }) : json({ status: "unavailable" }, 503);
  } else {
    // Le coach juge finement (refus, promesses) : Sonnet par défaut, une note par séance.
    run.model = env("AI_COMMERCIAL_COACH_MODEL") || quoteModel();
    const detected = detectedBreaches(history, VIOLATION_LABELS);
    const { data: profile } = candidateId
      ? { data: { first_name: candidateName } }
      : await asUser.from("profiles").select("first_name").eq("user_id", userId).maybeSingle();
    const review = await reviewTraining(
      llm,
      GUIDE,
      persona,
      history,
      detected,
      run,
      profile?.first_name?.trim() || null,
    );
    if (review && candidateId) {
      const { error } = await asUser.rpc("admin_save_candidate_test", {
        p_id: candidateId,
        p_persona: persona,
        p_score: review.total,
        p_review: review,
      });
      if (error) console.error("commercial-copilot : test du candidat non enregistré", error.code);
    } else if (review) {
      const { error } = await asUser.rpc("commercial_save_training", {
        p_persona: persona,
        p_score: review.total,
        p_turns: Math.min(turns, TRAINING_MAX_TURNS),
      });
      if (error) console.error("commercial-copilot : séance non enregistrée", error.code);
    }
    response = review ? json({ status: "ok", review }) : json({ status: "unavailable" }, 503);
  }
  await afterResponse(logAiRuns(admin, [run]));
  response.headers.set("Server-Timing", `ia;dur=${run.latency_ms}`);
  return response;
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const admin = adminClient();
    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      prospectId?: unknown;
      channel?: unknown;
      transcript?: unknown;
      persona?: unknown;
      history?: unknown;
      message?: unknown;
      candidateId?: unknown;
      text?: unknown;
      week?: unknown;
      usageId?: unknown;
      seconds?: unknown;
    } | null;

    // Conseils du lundi (ADR 0398) : demandés par la base, avec le secret des notifications.
    if (body?.action === "weekly") {
      const secret = env("NOTIFY_SECRET");
      const given = req.headers.get("x-menao-secret") ?? "";
      if (!secret || given.length !== secret.length || given !== secret) {
        return json({ status: "forbidden" }, 401);
      }
      return await weekly(admin, GUIDE, body.week);
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user || user.is_anonymous) return json({ status: "forbidden" }, 401);

    // Appels à la base avec le jeton du commercial : ses droits sont vérifiés par la base.
    const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    if (body && (body.action === "train" || body.action === "coach")) {
      return await training(admin, asUser, user.id, body);
    }
    // Coach de poche (ADR 0398) : objection, numéro, voix ; plafonds dans coach_reserve.
    if (body?.action === "objection") return await objection(admin, user.id, GUIDE, body.text);
    if (body?.action === "find_phone") {
      if (typeof body.prospectId !== "string" || !UUID.test(body.prospectId)) {
        return json({ status: "invalid" }, 400);
      }
      return await findPhone(admin, asUser, user.id, body.prospectId);
    }
    if (body?.action === "voice_start") {
      const { data: profile } = await asUser
        .from("profiles")
        .select("first_name")
        .eq("user_id", user.id)
        .maybeSingle();
      return await voiceStart(admin, user.id, body.persona, profile?.first_name?.trim() || null);
    }
    if (body?.action === "voice_end")
      return await voiceEnd(admin, user.id, body.usageId, body.seconds);

    const action = COPILOT_ACTIONS.find((a) => a === body?.action);
    const prospectId = typeof body?.prospectId === "string" ? body.prospectId : "";
    const channel = COPILOT_CHANNELS.find((c) => c === body?.channel);
    const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
    if (
      !action ||
      !UUID.test(prospectId) ||
      (action === "message" && !channel) ||
      (action === "report" &&
        (transcript.length < COPILOT_REPORT_MIN_LENGTH ||
          transcript.length > COPILOT_REPORT_MAX_LENGTH))
    ) {
      return json({ status: "invalid" }, 400);
    }

    // Le suivi du prospect est vérifié par les fonctions de la base.
    const { data: context, error: contextError } = await asUser.rpc("commercial_copilot_context", {
      p_id: prospectId,
    });
    if (contextError) {
      if (contextError.code === "42501") return json({ status: "forbidden" }, 403);
      if (contextError.code === "22023") return json({ status: "not_followed" }, 409);
      console.error("commercial-copilot : contexte illisible", contextError.code);
      return json({ status: "unavailable" }, 503);
    }
    if (!context) return json({ status: "not_followed" }, 409);

    if (!(await withinLimits(admin, user.id))) return json({ status: "rate_limited" }, 429);
    const llm = llmConfig();
    if (!llm) {
      console.error("commercial-copilot : aucune clé de modèle");
      return json({ status: "unavailable" }, 503);
    }

    const raw = context as CopilotContext;
    // Coordonnées retirées des textes libres du commercial avant l'envoi au modèle.
    const ctx: CopilotContext = {
      ...raw,
      notes: raw.notes ? scrubPersonalData(raw.notes) : null,
      comptes_rendus: (raw.comptes_rendus ?? []).map((r) => ({
        ...r,
        resume: scrubPersonalData(r.resume),
      })),
    };
    const now = parisNow();

    let demand: ProspectDemand | null = null;
    if (action !== "report") {
      const trades = prospectTradeCodes(ctx.ape_code);
      if (trades.length) {
        const { data: count } = await asUser.rpc("commercial_prospect_demand", {
          p_id: prospectId,
          p_trade_codes: trades,
          p_radius_km: PROSPECT_DEMAND_RADIUS_KM,
          p_days: PROSPECT_DEMAND_DAYS,
        });
        demand = {
          recherches: typeof count === "number" ? count : 0,
          jours: PROSPECT_DEMAND_DAYS,
          rayonKm: PROSPECT_DEMAND_RADIUS_KM,
          metiers: trades,
        };
      }
    }

    const run: AiRun = {
      function_name: "commercial-copilot",
      model: env("AI_COMMERCIAL_COPILOT_MODEL") || llm.primary,
      outcome: "erreur",
      latency_ms: 0,
    };

    let response: Response;
    if (action === "brief") {
      const { value, violations } = await generateBrief(llm, GUIDE, ctx, demand, now.date, run);
      if (!value) {
        response = json({ status: violations.length ? "rejected" : "unavailable" }, 503);
      } else {
        const stored: StoredCopilotBrief = { v: 1, ...value, demand };
        const { data: savedAt, error } = await asUser.rpc("commercial_save_brief", {
          p_id: prospectId,
          p_content: stored,
        });
        if (error) console.error("commercial-copilot : fiche non enregistrée", error.code);
        response = json({
          status: "ok",
          brief: stored,
          createdAt: savedAt ?? new Date().toISOString(),
        });
      }
    } else if (action === "message" && channel) {
      const { value, violations } = await generateMessage(
        llm,
        GUIDE,
        ctx,
        demand,
        channel,
        now.date,
        run,
      );
      response = value
        ? json({ status: "ok", message: value })
        : json({ status: violations.length ? "rejected" : "unavailable" }, 503);
    } else {
      const { value, violations } = await generateReport(
        llm,
        GUIDE,
        ctx,
        scrubPersonalData(transcript),
        now,
        run,
      );
      response = value
        ? json({ status: "ok", report: value })
        : json({ status: violations.length ? "rejected" : "unavailable" }, 503);
    }
    await afterResponse(logAiRuns(admin, [run]));
    response.headers.set("Server-Timing", `ia;dur=${run.latency_ms}`);
    return response;
  }),
);
