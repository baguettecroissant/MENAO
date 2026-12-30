// Edge Function chantier-assistant (F-488, ADR 0649) : un client pose une question sur ses travaux,
// l'assistante de l'artisan répond avec ce qu'il voit déjà dans son espace. Tout est lu avec le
// jeton du client : la base décide de ce qu'il peut voir. Dans le doute, rien n'est inventé, la
// question se transmet. Journal : métriques seules (ai_runs).
import { createClient } from "@supabase/supabase-js";
import {
  CHANTIER_QUESTION_MAX,
  CHANTIER_QUESTION_MIN,
  clientChantierFacts,
  type ClientChantierInput,
  parseClientAssistant,
} from "../../../packages/core/src/chantier-answer.ts";
import { CHANTIER_STATUSES } from "../../../packages/core/src/chantier-state.ts";
import { agentModel, type AiRun, llmConfig, logAiRuns } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { answerChantierQuestion } from "./answer.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_PER_HOUR = 1500;

type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const UNITS: Record<string, string> = { u: "unité", h: "h", m2: "m²", m3: "m³", ml: "m", l: "L" };
const quantity = (line: Row) => {
  const milli = n(line.quantity_milli);
  const unit = s(line.unit);
  return milli === null || !unit
    ? null
    : `${(milli / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 3 })} ${UNITS[unit] ?? unit}`;
};

/** Lignes du devis ; celles « en option » ne sont pas dans son prix (lot 111). */
const quoteLines = (lines: unknown, option: boolean) =>
  (Array.isArray(lines) ? lines : []).flatMap((l) => {
    const line = row(l);
    const title = s(line.designation);
    return title && (line.is_option === true) === option
      ? [{ title, detail: s(line.description), quantity: quantity(line) }]
      : [];
  });

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const admin = adminClient();
    const user = token ? (await admin.auth.getUser(token)).data.user : null;
    if (!token || !user || user.is_anonymous) return json({ status: "forbidden" }, 401);
    const body = row(await req.json().catch(() => null));
    const id = typeof body.chantierId === "string" && UUID.test(body.chantierId) && body.chantierId;
    const question = (s(body.question) ?? "").trim();
    if (!id || question.length < CHANTIER_QUESTION_MIN || question.length > CHANTIER_QUESTION_MAX) {
      return json({ status: "invalid" }, 400);
    }
    const llm = llmConfig();
    if (!llm) return json({ status: "unavailable" }, 503);
    const mine = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: gate } = await mine.rpc("chantier_question_start", { p_chantier_id: id });
    if (gate === "limite") return json({ status: "limite" }, 429);
    if (gate !== "ok") return json({ status: "ferme" }, 403);
    const { data: free } = await admin.rpc("consume_rate_limit", {
      p_key: "chantier-assistant:all",
      p_max: MAX_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (free !== true) return json({ status: "unavailable" }, 429);

    const [chantier, updates, quotes, days, amendments, money, reception, assistant] =
      await Promise.all([
        mine.rpc("particulier_chantiers", { p_chantier_id: id }),
        mine
          .from("chantier_updates")
          .select("kind, message, created_at")
          .eq("chantier_id", id)
          .order("created_at", { ascending: false })
          .limit(60),
        mine
          .from("quotes")
          .select("numero, status, signed_at, valid_until, total_ttc_cents, document")
          .eq("chantier_id", id)
          .neq("status", "brouillon")
          .order("version", { ascending: false })
          .limit(1),
        mine
          .from("chantier_work_slots")
          .select("starts_at")
          .eq("chantier_id", id)
          .gt("ends_at", new Date().toISOString())
          .order("starts_at")
          .limit(60),
        mine
          .from("quote_amendments")
          .select("number, status, total_ttc_cents")
          .eq("chantier_id", id)
          .neq("status", "brouillon")
          .order("number"),
        mine.rpc("chantier_money_summary", { p_chantier_id: id }),
        mine.from("receptions").select("reserves").eq("chantier_id", id).maybeSingle(),
        mine.rpc("chantier_assistant", { p_chantier_id: id }),
      ]);
    // Une lecture ratée ne devient jamais un fait (« aucun jour posé ») : mieux vaut réessayer.
    const failed = [chantier, updates, quotes, days, amendments, money, reception, assistant].find(
      (r) => r.error,
    );
    if (failed) {
      console.error("chantier-assistant : lecture", failed.error?.code ?? "?");
      return json({ status: "unavailable" }, 503);
    }
    const c = row((chantier.data as unknown[] | null)?.[0]);
    const status = CHANTIER_STATUSES.find((x) => x === c.status);
    const who = parseClientAssistant(assistant.data);
    if (!status || !who) return json({ status: "ferme" }, 403);

    const quote = row(quotes.data?.[0]);
    const document = row(quote.document);
    const terms = row(document.terms);
    const input: ClientChantierInput = {
      title: s(c.title) ?? "Travaux",
      status,
      company: who.company,
      artisan: s(c.artisan_name) ?? who.company,
      place: s(c.ville_nom),
      visitAt: s(c.appointment_at),
      startAt: s(c.start_at),
      finishedAt: s(c.finished_at),
      workDays: (days.data ?? []).map((d) => String(d.starts_at)),
      updates: (updates.data ?? []).flatMap((u) =>
        s(u.message) ? [{ at: String(u.created_at), text: String(u.message) }] : [],
      ),
      photos: (updates.data ?? []).flatMap((u) =>
        u.kind === "photo" ? [String(u.created_at)] : [],
      ),
      quote: s(quote.status)
        ? {
            number: s(quote.numero),
            signedAt: s(quote.signed_at),
            validUntil: s(quote.valid_until),
            durationDays: n(terms.duration_days),
            totalTtcCents: n(quote.total_ttc_cents) ?? 0,
            lines: quoteLines(document.lines, false),
            options: quoteLines(document.lines, true),
            note: s(document.note),
          }
        : null,
      amendments: (amendments.data ?? []).map((a) => ({
        number: n(a.number) ?? 1,
        status: String(a.status),
        totalTtcCents: n(a.total_ttc_cents) ?? 0,
      })),
      money: money.data,
      reserves: s(reception.data?.reserves),
    };
    const run: AiRun = {
      function_name: "chantier-assistant",
      model: agentModel(),
      outcome: "erreur",
      latency_ms: 0,
    };
    const answer = await answerChantierQuestion(
      llm,
      clientChantierFacts(input, new Date()),
      who.questions,
      question,
      run,
    );
    const [saved] = await Promise.all([
      admin.rpc("chantier_question_save", {
        p_chantier_id: id,
        p_user: user.id,
        p_question: question,
        p_reponse: answer,
      }),
      logAiRuns(admin, [run]),
    ]);
    if (!saved.data) return json({ status: "unavailable" }, 503);
    return json({ status: "ok", id: saved.data, reponse: answer });
  }),
);
