// Coach de poche des conseillers (F-198, ADR 0398), dans la fonction commercial-copilot :
// - « objection » : deux lignes à dire et une question à poser, d'après le guide terrain ;
// - « find_phone » : numéro publié par l'entreprise, cherché sur le web (site, fiche Google,
//   Pages Jaunes, page Facebook…) puis vérifié dans la page quand elle se laisse lire (numéro et nom
//   présents) ; source renvoyée au conseiller qui confirme (ADR 0510) ;
// - « voice_start » / « voice_end » : entraînement à voix haute (Vapi), minutes réservées puis
//   ramenées à la durée réelle ; la note vient ensuite du coach existant (« coach ») ;
// - « weekly » : conseils du lundi tirés des comptes rendus, demandés par la base (secret partagé).
// Chaque appel payant passe par coach_reserve (plafonds du jour et du mois). Journal : métriques.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OBJECTION_MAX_LENGTH,
  OBJECTION_MIN_LENGTH,
  WEEKLY_TIPS_MIN_REPORTS,
  isPremiumFrenchPhone,
  isPublicHttpsUrl,
  normalizeFrenchPhone,
  pageMentionsName,
  pageMentionsPhone,
  parseObjectionAnswer,
  parseWeeklyTips,
  type ObjectionAnswer,
} from "../../../packages/core/src/commercial-coach.ts";
import {
  TRAINING_PERSONAS,
  copilotViolations,
} from "../../../packages/core/src/commercial-copilot.ts";
import { scrubPersonalData } from "../../../packages/core/src/project.ts";
import { llmConfig, logAiRuns, type AiRun, type LlmConfig } from "../_shared/ai.ts";
import { json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { generate } from "./copilot.ts";
import { PERSONAS, personaPrompt } from "./training.ts";

/** Une réservation refusée : la raison, telle que l'écran l'explique. */
async function reserve(
  admin: SupabaseClient,
  userId: string,
  tool: "objection" | "bilan" | "numero" | "voix",
  units: number,
): Promise<{ ok: true; usageId: string; units: number } | { ok: false; response: Response }> {
  const { data, error } = await admin.rpc("coach_reserve", {
    p_user: userId,
    p_tool: tool,
    p_units: units,
  });
  const result = (data ?? {}) as { status?: string; usage_id?: string; units?: number };
  if (error || !result.status) return { ok: false, response: json({ status: "unavailable" }, 503) };
  if (result.status === "interdit")
    return { ok: false, response: json({ status: "forbidden" }, 403) };
  if (result.status !== "ok") return { ok: false, response: json({ status: result.status }, 429) };
  return { ok: true, usageId: result.usage_id ?? "", units: Number(result.units ?? units) };
}

const objectionSchema = {
  type: "object",
  properties: { say: { type: "string" }, ask: { type: "string" } },
  required: ["say", "ask"],
  additionalProperties: false,
};

/** Réponse express : deux lignes à dire, puis une question qui relance l'échange. */
export async function objection(
  admin: SupabaseClient,
  userId: string,
  guide: string,
  text: unknown,
): Promise<Response> {
  const said = typeof text === "string" ? scrubPersonalData(text.replace(/\s+/g, " ").trim()) : "";
  if (said.length < OBJECTION_MIN_LENGTH || said.length > OBJECTION_MAX_LENGTH) {
    return json({ status: "invalid" }, 400);
  }
  const llm = llmConfig();
  if (!llm) return json({ status: "unavailable" }, 503);
  const reserved = await reserve(admin, userId, "objection", 1);
  if (!reserved.ok) return reserved.response;
  const run: AiRun = {
    function_name: "commercial-copilot",
    model: env("AI_COMMERCIAL_COPILOT_MODEL") || llm.primary,
    outcome: "erreur",
    latency_ms: 0,
  };
  const task = `Tâche : réponse express à une objection, pendant que le commercial est devant l'artisan.
L'artisan vient de dire : <objection>${said}</objection>
Donne :
- "say" : ce que le commercial répond, à l'oral, en deux phrases courtes au plus (40 mots au plus), d'après le guide. Commence par reconnaître l'objection.
- "ask" : une seule question courte à poser ensuite pour relancer l'échange.
Si ce n'est pas une objection sur MENAO, réponds quand même avec une phrase d'écoute et une question pour comprendre.`;
  const { value } = await generate<ObjectionAnswer>(
    llm,
    guide,
    task,
    objectionSchema,
    run,
    400,
    (raw) => {
      const answer = parseObjectionAnswer(raw);
      return {
        value: answer,
        violations: answer ? copilotViolations(`${answer.say} ${answer.ask}`) : [],
      };
    },
  );
  await logAiRuns(admin, [run]);
  return value ? json({ status: "ok", ...value }) : json({ status: "unavailable" }, 503);
}

/** Texte d'une page publique, sans suivre plus d'une redirection ; 1,5 Mo au plus. */
async function pageText(url: string): Promise<string | null> {
  if (!isPublicHttpsUrl(url)) return null;
  try {
    let response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "MENAO-verification/1.0", Accept: "text/html" },
    });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      const target = next ? new URL(next, url).toString() : "";
      if (!isPublicHttpsUrl(target)) return null;
      response = await fetch(target, {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "MENAO-verification/1.0", Accept: "text/html" },
      });
    }
    if (!response.ok || !response.body) return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < 1_500_000) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => undefined);
    const all = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      all.set(c.subarray(0, Math.min(c.length, size - offset)), offset);
      offset += c.length;
      if (offset >= size) break;
    }
    return new TextDecoder().decode(all);
  } catch {
    return null;
  }
}

/** Dernier objet JSON d'un texte (réponse du modèle après ses recherches). */
function lastJson(text: string): Record<string, unknown> | null {
  const matches = text.match(/\{[^{}]*\}/g);
  for (const m of [...(matches ?? [])].reverse()) {
    try {
      const value = JSON.parse(m);
      if (value && typeof value === "object") return value as Record<string, unknown>;
    } catch {
      // essai suivant
    }
  }
  return null;
}

/**
 * Numéro publié par l'entreprise (ADR 0510) : recherche web (5 au plus) avec le nom commercial,
 * l'adresse et le métier, sur son site, sa fiche Google, Pages Jaunes (jamais le numéro de mise en
 * relation), sa page Facebook ou un annuaire officiel. MENAO relit ensuite la page : si elle cite le
 * numéro et l'entreprise, il est « vérifié » ; si elle refuse la lecture (site qui bloque les
 * robots), il est proposé « à vérifier » avec sa source ; si elle ne le cite pas, il est écarté.
 * Rien n'est gardé ici : le conseiller confirme, puis l'écran l'enregistre.
 */
export async function findPhone(
  admin: SupabaseClient,
  asUser: SupabaseClient,
  userId: string,
  prospectId: string,
): Promise<Response> {
  const { data, error } = await asUser.rpc("commercial_prospect", { p_id: prospectId });
  const prospect = Array.isArray(data) ? data[0] : null;
  if (error?.code === "42501") return json({ status: "forbidden" }, 403);
  if (error || !prospect) return json({ status: "not_found" }, 404);
  if (prospect.followed_by_other) return json({ status: "forbidden" }, 403);
  const llm = llmConfig();
  if (!llm) return json({ status: "unavailable" }, 503);
  const reserved = await reserve(admin, userId, "numero", 1);
  if (!reserved.ok) return reserved.response;
  const run: AiRun = {
    function_name: "commercial-copilot",
    // Sonnet : la recherche demande de croiser plusieurs pages, Haiku abandonnait trop tôt.
    model: env("AI_COMMERCIAL_PHONE_MODEL") || "claude-sonnet-5-6",
    outcome: "erreur",
    latency_ms: 0,
  };
  const names = [prospect.enseigne, prospect.denomination].filter(Boolean) as string[];
  const started = Date.now();
  let found: { phone: string; url: string; verified: boolean } | null = null;
  try {
    const response = await llm.client.messages.create(
      {
        model: run.model,
        // Le raisonnement compte dans la limite.
        max_tokens: 6_000,
        output_config: { effort: "medium" },
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
            max_uses: 5,
            user_location: {
              type: "approximate",
              country: "FR",
              city: prospect.commune ?? undefined,
            },
          },
        ],
        messages: [
          {
            role: "user",
            content: `Trouve le numéro de téléphone professionnel de cette entreprise française du bâtiment (souvent un artisan seul, sans site web).
${prospect.enseigne ? `Nom commercial : ${prospect.enseigne}\n` : ""}Raison sociale : ${prospect.denomination ?? ""}
Activité : ${prospect.ape_code ?? ""}
Adresse : ${prospect.adresse ?? ""} ${prospect.code_postal ?? ""} ${prospect.commune ?? ""}

Cherche dans cet ordre, en variant les requêtes (nom commercial, raison sociale, nom + commune, nom + métier) :
1. son propre site ou sa page de contact ;
2. sa fiche Google (Google Maps) ;
3. sa fiche Pages Jaunes, en ne gardant que le numéro direct de l'entreprise, jamais un numéro de mise en relation ou surtaxé (08…) ;
4. sa page Facebook ou Instagram professionnelle ;
5. un annuaire officiel (Chambre de métiers, Qualibat, RGE France Rénov', mairie).
Vérifie que c'est bien la même entreprise (même nom et même commune ou adresse). Un portable (06, 07) est accepté s'il est publié pour l'entreprise.
Réponds en terminant par un objet JSON seul : {"phone": "numéro tel qu'écrit", "url": "adresse https exacte de la page où il figure"}, ou {"phone": null, "url": null} si tu ne le trouves pas. N'invente rien.`,
          },
        ],
      },
      { timeout: 60_000, maxRetries: 0 },
    );
    run.latency_ms = Date.now() - started;
    run.input_tokens = response.usage?.input_tokens ?? null;
    run.output_tokens = response.usage?.output_tokens ?? null;
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("\n");
    const answer = lastJson(text);
    const raw = typeof answer?.phone === "string" ? normalizeFrenchPhone(answer.phone) : null;
    const phone = raw && !isPremiumFrenchPhone(raw) ? raw : null;
    const url = typeof answer?.url === "string" ? answer.url : "";
    run.outcome = "peu_sur";
    if (phone && isPublicHttpsUrl(url)) {
      const page = await pageText(url);
      if (page === null) {
        // Page illisible pour MENAO (robots refusés) : proposée avec sa source, à vérifier.
        found = { phone, url, verified: false };
        run.outcome = "ok";
        run.confidence = 0.5;
      } else if (pageMentionsPhone(page, phone) && pageMentionsName(page, names)) {
        found = { phone, url, verified: true };
        run.outcome = "ok";
        run.confidence = 1;
      }
    }
  } catch (error) {
    run.latency_ms = Date.now() - started;
    console.error(
      "commercial-copilot : recherche du numéro en échec",
      error instanceof Error ? error.name : "",
    );
  }
  await logAiRuns(admin, [run]);
  if (run.outcome === "erreur") return json({ status: "unavailable" }, 503);
  return found ? json({ status: "ok", ...found }) : json({ status: "not_found" });
}

/** Entraînement à voix haute : minutes réservées, assistante et variables de l'appel. */
export async function voiceStart(
  admin: SupabaseClient,
  userId: string,
  persona: unknown,
  firstName: string | null,
): Promise<Response> {
  const chosen = TRAINING_PERSONAS.find((p) => p === persona);
  if (!chosen) return json({ status: "invalid" }, 400);
  const assistantId = env("VAPI_TRAINING_ASSISTANT_ID");
  if (!assistantId) return json({ status: "unavailable" }, 503);
  const reserved = await reserve(admin, userId, "voix", 10);
  if (!reserved.ok) return reserved.response;
  return json({
    status: "ok",
    assistantId,
    usageId: reserved.usageId,
    maxSeconds: Math.round(reserved.units * 60),
    variables: {
      persona_prompt: `${personaPrompt(chosen)}\n\nC'est un appel téléphonique : réponds à l'oral, en une ou deux phrases courtes, sans liste ni mise en forme.`,
      premier_mot: PERSONAS[chosen].opener,
      conseiller: firstName ?? "",
    },
  });
}

export async function voiceEnd(
  admin: SupabaseClient,
  userId: string,
  usageId: unknown,
  seconds: unknown,
): Promise<Response> {
  if (typeof usageId !== "string" || !/^[0-9a-f-]{36}$/.test(usageId)) {
    return json({ status: "invalid" }, 400);
  }
  const s = typeof seconds === "number" && Number.isFinite(seconds) ? Math.round(seconds) : 0;
  await admin.rpc("coach_release_voice", { p_user: userId, p_usage: usageId, p_seconds: s });
  return json({ status: "ok" });
}

const tipsSchema = {
  type: "object",
  properties: {
    tips: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          text: { type: "string" },
          source: { type: "string" },
        },
        required: ["title", "text", "source"],
        additionalProperties: false,
      },
    },
  },
  required: ["tips"],
  additionalProperties: false,
};

type WeeklyInput = {
  commercial_id: string;
  user_id: string;
  first_name: string | null;
  reports: {
    jour: string;
    heure: string;
    metier: string | null;
    commune: string | null;
    resume: string;
    interet: string;
    objections: string[];
  }[];
  stats: Record<string, number>;
};

/** Conseils du lundi pour tous les conseillers qui n'ont pas encore les leurs. */
export async function weekly(
  admin: SupabaseClient,
  guide: string,
  week: unknown,
): Promise<Response> {
  if (typeof week !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(week)) {
    return json({ status: "invalid" }, 400);
  }
  const { data, error } = await admin.rpc("coach_weekly_inputs", { p_week: week });
  if (error) return json({ status: "unavailable" }, 503);
  const llm: LlmConfig | null = llmConfig();
  const runs: AiRun[] = [];
  let done = 0;
  for (const row of (data ?? []) as WeeklyInput[]) {
    let tips: unknown[] = [];
    if (llm && row.reports.length >= WEEKLY_TIPS_MIN_REPORTS) {
      const reserved = await reserve(admin, row.user_id, "bilan", 1);
      if (reserved.ok) {
        const run: AiRun = {
          function_name: "commercial-copilot",
          model: env("AI_COMMERCIAL_COPILOT_MODEL") || llm.primary,
          outcome: "erreur",
          latency_ms: 0,
        };
        const reports = row.reports.map((r) => ({ ...r, resume: scrubPersonalData(r.resume) }));
        const task = `Tâche : bilan du lundi d'un commercial. Voici ses chiffres de la semaine passée (${JSON.stringify(row.stats)}) et ses comptes rendus (jour, heure, code APE du métier, commune, résumé, intérêt, objections) :
<comptes_rendus>${JSON.stringify(reports)}</comptes_rendus>
Donne au plus 3 conseils concrets pour cette semaine, tirés uniquement de ces comptes rendus (moments qui marchent, étapes qui bloquent, objections qui reviennent et la réponse du guide). Chaque conseil : "title" (8 mots au plus), "text" (2 phrases courtes au plus, chiffrées si les comptes rendus le permettent), "source" (d'où il vient : jours ou nombre de comptes rendus, sans nom de personne). Rien d'inventé : moins de conseils plutôt qu'un conseil sans source. Aucun objectif chiffré, aucune pression.`;
        const { value } = await generate<unknown[]>(
          llm,
          guide,
          task,
          tipsSchema,
          run,
          900,
          (raw) => {
            const parsed = parseWeeklyTips((raw as { tips?: unknown })?.tips);
            return {
              value: parsed.length ? parsed : null,
              violations: copilotViolations(parsed.map((t) => `${t.title} ${t.text}`).join(" ")),
            };
          },
        );
        runs.push(run);
        tips = value ?? [];
      }
    }
    const { error: saveError } = await admin.rpc("coach_save_weekly_tips", {
      p_commercial: row.commercial_id,
      p_week: week,
      p_tips: tips,
      p_stats: row.stats,
    });
    if (!saveError) done++;
  }
  await logAiRuns(admin, runs);
  return json({ status: "ok", done });
}
