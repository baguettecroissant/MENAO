// Préparation d'un geste : les faits lus en base, le calcul dans @menao/core, les mots par le modèle.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDays,
  type AgendaItem,
  agendaItemsFrom,
  type HoursRange,
  minutesToTime,
  parisDateTime,
} from "../../../packages/core/src/agenda.ts";
import { agentEuros } from "../../../packages/core/src/agent-quote.ts";
import { parisLocalToDate } from "../../../packages/core/src/appointment.ts";
import {
  adviceSlots,
  fillShiftReply,
  ofName,
  parseReviewPoints,
  type PreparationView,
  quoteReviewPoints,
  requestAdvice,
  REVIEW_MAX,
  reviewFingerprint,
  type ReviewLine,
  reviewQuantity,
  safeToSendAlone,
  shiftForAbsence,
} from "../../../packages/core/src/assistant-prepare.ts";
import {
  agentDate,
  agentDay,
  agentInstant,
} from "../../../packages/core/src/space-agent-values.ts";
import {
  cashView,
  fillView,
  marginView,
  monthView,
  reviewView,
} from "../../../packages/core/src/assistant-watch.ts";
import { parseReviewFacts } from "../../../packages/core/src/business-review.ts";
import { cashForecast, parseCashFacts } from "../../../packages/core/src/cash-forecast.ts";
import { parseFillCandidates, planningFill } from "../../../packages/core/src/planning-fill.ts";
import {
  dryFreeDay,
  parseWeatherDays,
  parseWeatherThreats,
  WEATHER_RISKS,
  weatherView,
} from "../../../packages/core/src/weather.ts";
import {
  compareSuppliers,
  parseSupplierLines,
} from "../../../packages/core/src/supplier-prices.ts";
import { spellMenao } from "../../../packages/core/src/menao-name.ts";
import { agentModel, type AiRun, llmConfig, logAiRuns } from "../_shared/ai.ts";
import {
  REMINDER_PROMPT,
  REMINDER_SCHEMA,
  REPLY_PROMPT,
  REPLY_SCHEMA,
  REQUEST_PROMPT,
  REQUEST_SCHEMA,
  REVIEW_PROMPT,
  REVIEW_SCHEMA,
  VOICE,
} from "./prompts.ts";

const MODEL_TIMEOUT_MS = 90_000;
const SLOT_DAYS = 42;

type Row = Record<string, unknown>;
export type Context = Row & { geste: string };
export type Prepared = {
  view: PreparationView;
  texte: string | null;
  args: Row;
  autonome: boolean;
};

const s = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const n = (value: unknown): number | null =>
  value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value);
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);
/** Une donnée du client ne ferme pas sa balise. */
const inert = (value: string | null) => (value ?? "").replace(/[<>]/g, " ").slice(0, 4000);
const COUNT = [
  "Aucun point n'est",
  "Un point est",
  "Deux points sont",
  "Trois points sont",
  "Quatre points sont",
];

/** Appel du modèle en sortie structurée ; lève une erreur si la réponse n'est pas utilisable. */
async function write(
  admin: SupabaseClient,
  prompt: string,
  schema: Row,
  data: string,
  effort: "low" | "medium",
): Promise<Row> {
  const llm = llmConfig();
  if (!llm) throw new Error("clé");
  const model = agentModel();
  const run: AiRun = { function_name: "artisan-prepare", model, outcome: "erreur", latency_ms: 0 };
  const started = Date.now();
  try {
    const response = await llm.client.messages.create(
      {
        model,
        max_tokens: 6000,
        thinking: { type: "adaptive" },
        system: [
          { type: "text", text: `${VOICE}\n\n${prompt}`, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: data }],
        output_config: { effort, format: { type: "json_schema", schema } },
      },
      { timeout: MODEL_TIMEOUT_MS },
    );
    run.input_tokens = response.usage?.input_tokens ?? null;
    run.output_tokens = response.usage?.output_tokens ?? null;
    if (response.stop_reason !== "end_turn") {
      run.outcome = response.stop_reason === "refusal" ? "refus" : "invalide";
      throw new Error(run.outcome);
    }
    const body = response.content.find((b) => b.type === "text")?.text ?? "";
    const parsed = JSON.parse(body) as Row;
    run.outcome = "ok";
    return parsed;
  } catch (error) {
    if (error instanceof SyntaxError) run.outcome = "invalide";
    throw error;
  } finally {
    run.latency_ms = Date.now() - started;
    await logAiRuns(admin, [run]);
  }
}

const habits = (context: Context) =>
  `<habitudes>\n${
    rows(context.memoire as unknown).length
      ? (context.memoire as unknown[]).map((m) => `- ${inert(s(m))}`).join("\n")
      : "(rien)"
  }\n</habitudes>`;
// « ? » et « ! » ne passent jamais seuls à la ligne.
const said = (value: unknown, max: number) =>
  spellMenao(s(value) ?? "")
    .replace(/ (?=[?!:;»])/g, "\u00a0")
    .slice(0, max);

type Agenda = {
  items: AgendaItem[];
  hours: HoursRange[];
  absences: { startsOn: string; endsOn: string }[];
  sites: Map<string, { title: string; dates: string[]; team: string[] }>;
  slots: Map<string, { id: string; date: string; start: string; end: string }[]>;
};
function readAgenda(raw: Row, now: Date): Agenda {
  const today = parisDateTime(now).date;
  const clock = (iso: unknown) => parisDateTime(new Date(String(iso)));
  const slots: Agenda["slots"] = new Map();
  for (const w of rows(raw.travaux)) {
    const from = clock(w.starts_at);
    const key = String(w.chantier_id);
    slots.set(key, [
      ...(slots.get(key) ?? []),
      {
        id: String(w.id),
        date: from.date,
        start: minutesToTime(from.minutes),
        end: minutesToTime(clock(w.ends_at).minutes),
      },
    ]);
  }
  return {
    slots,
    sites: new Map(
      rows(raw.chantiers).map((c) => [
        String(c.chantier_id),
        {
          title: s(c.title) ?? "un autre chantier",
          dates: (slots.get(String(c.chantier_id)) ?? []).map((w) => w.date),
          team: (c.equipe as string[] | null) ?? [],
        },
      ]),
    ),
    hours: rows(raw.horaires) as unknown as HoursRange[],
    absences: rows(raw.absences).map((a) => ({
      startsOn: String(a.starts_on),
      endsOn: String(a.ends_on),
    })),
    items: agendaItemsFrom({
      chantiers: rows(raw.chantiers).map((c) => ({
        chantierId: String(c.chantier_id),
        status: String(c.status),
        title: s(c.title) ?? "Chantier",
        codePostal: s(c.code_postal),
        villeNom: s(c.ville_nom),
        appointmentAt: s(c.visite),
        appointmentMinutes: n(c.visite_min),
        startAt: s(c.start_at),
      })),
      blocked: rows(raw.bloques).map((b) => ({
        id: String(b.id),
        startsAt: String(b.starts_at),
        endsAt: String(b.ends_at),
        label: s(b.label),
        place: s(b.place),
        repeatUntil: s(b.repeat_until),
        skippedDates: (b.skipped_dates as string[] | null) ?? null,
      })),
      external: rows(raw.telephone).map((e) => ({
        id: String(e.id),
        startsAt: String(e.starts_at),
        endsAt: String(e.ends_at),
      })),
      workSlots: rows(raw.travaux).map((w) => ({
        id: String(w.id),
        chantierId: String(w.chantier_id),
        startsAt: String(w.starts_at),
        endsAt: String(w.ends_at),
      })),
      proposals: rows(raw.proposes).map((p) => ({
        id: String(p.id),
        requestId: String(p.request_id),
        slots: (p.slots ?? []) as string[],
        title: null,
        place: null,
      })),
      from: parisLocalToDate(today, "00:00"),
      to: parisLocalToDate(addDays(today, SLOT_DAYS), "00:00"),
    }),
  };
}

// ---------------------------------------------------------------------------
// Demande reçue
// ---------------------------------------------------------------------------
async function request(admin: SupabaseClient, c: Context, now: Date): Promise<Prepared> {
  const agenda = readAgenda((c.agenda ?? {}) as Row, now);
  const slots = adviceSlots({ ...agenda, now });
  const client = s(c.client) ?? "votre client";
  const description = s(c.description) ?? "";
  const { conseil, raisons } = requestAdvice(
    {
      km: n(c.km),
      horsZone: c.hors_zone === true,
      urgence: c.urgence === true,
      budget: s(c.budget),
      size:
        n(c.size_min_cents) === null
          ? null
          : { minCents: n(c.size_min_cents)!, maxCents: n(c.size_max_cents) },
      jobRange: { minCents: n(c.job_min_cents) ?? 0, maxCents: n(c.job_max_cents) },
      signedCents: ((c.signes ?? []) as unknown[]).map(Number),
      description,
      annee: n(c.annee),
    },
    slots,
  );
  const words = await write(
    admin,
    REQUEST_PROMPT,
    REQUEST_SCHEMA,
    `<demande>\nPrénom : ${inert(s(c.client)) || "inconnu"}\nMétier : ${inert(s(c.metier))}\nVille : ${inert(s(c.ville))}\n${
      c.urgence === true ? "Urgent\n" : ""
    }Travaux : ${inert(description)}\nMessage : ${inert(s(c.message)) || "(aucun)"}\n</demande>\n${habits(c)}`,
    "low",
  );
  const caution = said(words.prudence, 200).replace(/[.\s]+$/, "");
  // L'amiante est déjà dite par l'année du logement : elle ne change pas le conseil.
  const known = /amiante/i.test(caution) && raisons.some((r) => /amiante/i.test(r.texte));
  const doubt = known ? "" : caution;
  const reasons = doubt ? [{ texte: doubt, attention: true }, ...raisons].slice(0, 4) : raisons;
  const advice = doubt ? "regarder" : conseil;
  const texte = said(words.message, 1000);
  const why = reasons.find((r) => (advice === "prendre" ? !r.attention : r.attention));
  return {
    texte,
    args: { creneaux: slots.map((x) => x.debut) },
    autonome: advice === "prendre" && safeToSendAlone(texte, description),
    view: {
      de: ofName("Demande", client),
      titre: said(words.titre, 80) || "Nouvelle demande",
      dit: `${advice === "prendre" ? "Je vous conseille de la prendre." : "Regardez-la avant de répondre."}${why ? ` ${why.texte}.` : ""}`,
      conseil: advice,
      raisons: reasons,
      creneaux: slots,
      texte,
      max: 1000,
      client,
    },
  };
}

// ---------------------------------------------------------------------------
// Message d'un client
// ---------------------------------------------------------------------------
async function reply(admin: SupabaseClient, c: Context, now: Date): Promise<Prepared | null> {
  const today = parisDateTime(now).date;
  const agenda = readAgenda((c.agenda ?? {}) as Row, now);
  const id = String(c.chantier_id);
  const mine = (agenda.slots.get(id) ?? []).filter((w) => w.date >= today);
  const client = s(c.client) ?? "votre client";
  const messages = rows(c.messages);
  const visit = agenda.items.find((i) => i.kind === "visite" && i.chantierId === id);
  const quote = c.devis as Row | null;
  const facts = [
    "<agenda>",
    `Chantier : ${inert(s(c.titre))}`,
    visit ? `Visite : ${agentInstant(visit.start, today)}` : "",
    mine.length
      ? `Travaux : ${mine.map((w) => `${agentDay(w.date, today)} (${w.date}) de ${w.start} à ${w.end}`).join(" ; ")}`
      : "Aucun jour de travaux prévu",
    "</agenda>",
    quote
      ? `<devis>\nÉtat : ${quote.statut === "signe" ? "signé" : "envoyé, en attente de réponse"}\nTotal : ${agentEuros(n(quote.total_ttc_cents) ?? 0)} TTC\n${
          s(quote.valable) ? `Valable jusqu'au ${agentDay(String(quote.valable), today)}\n` : ""
        }${(quote.lignes as ReviewLine[])
          .map(
            (l) =>
              `- ${inert(l.designation)}, ${reviewQuantity(l.quantityMilli, l.unit)}${l.isOption ? " (en option)" : ""}`,
          )
          .join("\n")}\n</devis>`
      : "<devis>\nAucun devis envoyé\n</devis>",
  ]
    .filter(Boolean)
    .join("\n");
  const words = await write(
    admin,
    REPLY_PROMPT,
    REPLY_SCHEMA,
    `Aujourd'hui : ${agentDay(today)} (${today})\nPrénom du client : ${inert(client)}\n${facts}\n<conversation>\n${messages
      .map(
        (m) =>
          `${m.client ? "Client" : "Artisan"} (${agentInstant(String(m.le), today)}) : ${inert(s(m.texte)) || `[${s(m.genre) ?? "pièce jointe"}]`}`,
      )
      .join("\n")}\n</conversation>\n${habits(c)}`,
    "medium",
  );
  if (words.besoin === "rien") return null;
  const base = {
    de: ofName("Message", client),
    titre: said(words.titre, 80) || "Nouveau message",
    client,
    max: 2000,
  };
  if (words.besoin === "absence") {
    const absent = ((words.absences ?? []) as unknown[]).flatMap((d) => agentDate(d) ?? []);
    const shift = shiftForAbsence({
      slots: mine,
      absent,
      absences: agenda.absences,
      team: agenda.sites.get(id)?.team ?? [],
      others: [...agenda.sites].filter(([key]) => key !== id).map(([, site]) => site),
      today,
    });
    if (shift && !shift.conflict) {
      const texte = fillShiftReply(said(words.message, 1800), {
        reprise: shift.reprise,
        fin: shift.plan.fin,
      });
      // Un repère oublié laisserait une réponse sans date : l'artisan garde la main sur le texte.
      if (!/[{}]/.test(texte)) {
        return {
          texte,
          args: {
            jours: shift.slots.map((w) => ({ id: w.id, date: w.date, debut: w.start, fin: w.end })),
          },
          autonome: false,
          view: {
            ...base,
            texte,
            dit: `Je peux reprendre ${agentDay(shift.reprise, today)} et finir ${agentDay(shift.plan.fin, today)}. Aucun autre chantier ne gêne.`,
            plan: shift.plan,
          },
        };
      }
    }
    const texte =
      said(words.message_attente, 1800) ||
      "Bonjour, c'est noté. Je regarde le planning et je reviens vers vous.";
    return {
      texte,
      args: {},
      autonome: false,
      view: {
        ...base,
        texte,
        dit: shift?.conflict
          ? `Décaler ces travaux gênerait « ${shift.conflict} », prévu les mêmes jours. Je n'ai rien déplacé.`
          : "Aucun jour de travaux à décaler dans votre agenda : vérifiez les dates avec lui.",
      },
    };
  }
  const texte = said(words.message, 2000);
  if (!texte || /[{}]/.test(texte)) throw new Error("réponse inutilisable");
  const simple =
    words.besoin === "simple" && safeToSendAlone(texte, facts.replace(/\(\d{4}-\d\d-\d\d\)/g, ""));
  return {
    texte,
    args: {},
    autonome: simple,
    view: { ...base, texte, dit: said(words.dit, 300), simple },
  };
}

// ---------------------------------------------------------------------------
// Devis sans réponse
// ---------------------------------------------------------------------------
async function reminder(admin: SupabaseClient, c: Context, now: Date): Promise<Prepared> {
  const client = s(c.client) ?? "votre client";
  const phone = c.compte === true ? null : s(c.telephone);
  const total = agentEuros(n(c.total_ttc_cents) ?? 0);
  const days = Math.floor((now.getTime() - Date.parse(String(c.envoye_le))) / 86_400_000);
  const data = `Client : ${inert(client)}\nChantier : ${inert(s(c.titre))}\nDevis : ${total} TTC, envoyé il y a ${days} jours, valable jusqu'au ${agentDay(String(c.valable))}\nRelances déjà parties : ${n(c.relances) ?? 0}\nEntreprise : ${inert(s(c.entreprise))}\n${
    phone ? "Envoi : SMS" : "Envoi : message MENAO"
  }`;
  const words = await write(
    admin,
    REMINDER_PROMPT,
    REMINDER_SCHEMA,
    `${data}\n${habits(c)}`,
    "low",
  );
  const texte = said(words.message, 1000);
  if (!texte) throw new Error("relance vide");
  return {
    texte,
    args: {},
    autonome: c.compte === true && safeToSendAlone(texte, data),
    view: {
      de: "Relance",
      titre: `${s(c.titre)}, ${total}`,
      dit: `Le devis est parti il y a ${days} jours, sans réponse. Voici un mot simple, sans insister.`,
      texte,
      max: 1000,
      client,
      ...(phone ? { sms: phone } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Relecture d'un devis
// ---------------------------------------------------------------------------
export async function review(admin: SupabaseClient, c: Context, now: Date): Promise<Prepared> {
  const lines = (c.lignes ?? []) as ReviewLine[];
  const client = s(c.client) ?? "votre client";
  const words = await write(
    admin,
    REVIEW_PROMPT,
    REVIEW_SCHEMA,
    `<demande>\nPrénom : ${inert(client)}\nChantier : ${inert(s(c.titre))}\n${inert(s(c.description))}\n</demande>\n<devis>\n${lines
      .map(
        (l, i) =>
          `${i + 1}. ${inert(l.designation)}, ${reviewQuantity(l.quantityMilli, l.unit)}${l.isOption ? " (en option)" : ""}${l.description ? ` : ${inert(l.description)}` : ""}`,
      )
      .join("\n")}\nMot du devis : ${inert(s(c.note)) || "(aucun)"}\n</devis>\n${habits(c)}`,
    "medium",
  );
  const points = parseReviewPoints(words.points, lines).slice(0, REVIEW_MAX - 1);
  await admin.rpc("save_quote_review", {
    p_quote: c.quote_id,
    p_empreinte: reviewFingerprint(lines),
    p_points: points,
  });
  const sure = quoteReviewPoints({
    lines,
    past: rows(c.anciens) as unknown as { sentOn: string; lines: ReviewLine[] }[],
    annee: n(c.annee),
    thisYear: now.getFullYear(),
    // Client du carnet : « Le client », jamais son nom entier dans une question.
    clientFirstName: c.compte === true ? s(c.client) : null,
  });
  const all = [...sure, ...points].slice(0, REVIEW_MAX);
  return {
    texte: null,
    args: {},
    autonome: false,
    view: {
      de: ofName("Devis", client),
      titre: `${s(c.titre)}, ${agentEuros(n(c.total_ttc_cents) ?? 0)}`,
      dit:
        all.length === 0
          ? "Je l'ai relu, je ne vois rien à reprendre. Il reste à le vérifier et à l'envoyer."
          : `Je l'ai relu. ${COUNT[all.length]} à voir avant de l'envoyer.`,
      points: all.map((p) => p.titre),
      client,
    },
  };
}

// ---------------------------------------------------------------------------
// Ce qu'elle surveille (F-486, ADR 0647) : calculé, sans appel au modèle
// ---------------------------------------------------------------------------
function watch(c: Context, now: Date): Prepared | null {
  const today = parisDateTime(now).date;
  const facts = (c.faits ?? {}) as Row;
  let view: PreparationView | null = null;
  if (c.geste === "tresorerie") {
    const cash = parseCashFacts(facts);
    view = cash && cashView(cashForecast(cash, today));
  } else if (c.geste === "trous") {
    const { items, hours, absences } = readAgenda((facts.agenda ?? {}) as Row, now);
    view = fillView(
      planningFill({
        items,
        hours,
        absences,
        toPlan: parseFillCandidates(facts.a_planifier),
        quotes: parseFillCandidates(facts.devis),
        now,
      }),
      today,
    );
  } else if (c.geste === "meteo") {
    const { items, hours, absences } = readAgenda((facts.agenda ?? {}) as Row, now);
    const threats = parseWeatherThreats(facts.menaces);
    const last = threats.at(-1)?.day.date;
    view = weatherView(
      threats,
      last
        ? dryFreeDay({
            after: last,
            risks: WEATHER_RISKS.filter((r) => (facts.gene as unknown[] | null)?.includes(r)),
            days: parseWeatherDays(facts.jours),
            items,
            hours,
            absences,
            now,
          })
        : null,
      today,
    );
  } else {
    const reviews = parseReviewFacts(facts);
    const site = reviews?.chantiers[0];
    if (c.geste === "conseil") {
      view = reviews && monthView(reviews, compareSuppliers(parseSupplierLines(c.lignes)));
    } else if (site) view = c.geste === "marge" ? marginView(site) : reviewView(site);
  }
  return view && { view, texte: null, args: {}, autonome: false };
}

/** `null` : rien d'utile à préparer. */
export function prepare(admin: SupabaseClient, c: Context, now: Date): Promise<Prepared | null> {
  switch (c.geste) {
    case "creneaux":
      return request(admin, c, now);
    case "reponse":
      return reply(admin, c, now);
    case "relance":
      return reminder(admin, c, now);
    case "devis":
      return review(admin, c, now);
    case "tresorerie":
    case "marge":
    case "bilan":
    case "conseil":
    case "trous":
    case "meteo":
      return Promise.resolve(watch(c, now));
    default:
      return Promise.resolve(null);
  }
}
