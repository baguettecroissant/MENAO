/**
 * Agents IA des formules (F-82, ADR 0231) : droits de l'artisan selon sa formule et minutes de voix
 * du mois, tels que les renvoie la base (`my_ai_agents`, `voice_artisan_agents`). Lecture défensive
 * (une valeur absente ou inattendue vaut « pas inclus »), et jauge des minutes.
 */

/**
 * Coût estimé d'une minute de voix pour MENAO, en centimes d'euro : 0,08 € en appel web, 0,09 à
 * 0,15 € au téléphone (rapport « Agents IA de MENAO : coûts et formules », 5 novembre 2026).
 */
export const VOICE_COST_CENTS_PER_MINUTE = 9;

/** Alerte à 80 % des minutes incluses (mêmes valeurs que `voice_record_usage`). */
export const VOICE_ALERT_RATIO = 0.8;

export const AI_REMINDER_MODES = ["non", "sms", "appel"] as const;
export type AiReminderMode = (typeof AI_REMINDER_MODES)[number];

export type AiAgentsRights = {
  voiceMinutes: number;
  secretary: boolean;
  conversationalQuote: boolean;
  advancedAccounting: boolean;
  reminders: AiReminderMode;
  lines: number;
  topUps: boolean;
  /** Appels d'offres et DPGF (ADR 0287) : formule Ultimate. */
  tenders: boolean;
  /** Import de catalogue dans la bibliothèque (ADR 0363) : toutes les offres depuis F-519. */
  catalogImport: boolean;
  /** Prix à jour d'après les factures et hausse des prix (ADR 0363) : Premium et Ultimate. */
  priceUpdates: boolean;
  /** Brouillon de devis préparé dès l'acceptation (ADR 0433) : Premium et Ultimate. */
  quoteDraft: boolean;
  /** Clients professionnels dans le carnet (ADR 0480) : Premium et Ultimate. */
  clientsPro: boolean;
  /** Factures de situation (ADR 0483) : Premium et Ultimate. */
  situations: boolean;
  /** Paiement en plusieurs fois pour ses clients (F-447, ADR 0609) : Premium et Ultimate. */
  installments: boolean;
};

/** Questions écrites du mois, partagées par toute l'entreprise (F-511, ADR 0670). */
export type AssistantQuestions = { included: number; used: number; remaining: number };

export type AiAgentsCall = { agent: string; seconds: number; at: string };

export type AiAgentsState = {
  plan: string | null;
  agents: AiAgentsRights;
  month: string | null;
  includedSeconds: number;
  usedSeconds: number;
  topUpSeconds: number;
  remainingSeconds: number;
  /** Réponses à voix haute dans l'espace (F-494) : un compteur à part de celui des appels. */
  assistant: { includedSeconds: number; usedSeconds: number; remainingSeconds: number };
  /** Questions écrites à l'assistante ; null : base pas encore à jour. */
  questions: AssistantQuestions | null;
  calls: AiAgentsCall[];
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const int = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const bool = (value: unknown) => value === true;

export function parseAssistantQuestions(raw: unknown): AssistantQuestions | null {
  const q = record(raw);
  const included = int(q.incluses);
  return included > 0 ? { included, used: int(q.utilisees), remaining: int(q.restantes) } : null;
}

export function parseAiAgents(raw: unknown): AiAgentsState {
  const r = record(raw);
  const a = record(r.agents);
  const spoken = record(r.assistante);
  const reminders = AI_REMINDER_MODES.find((mode) => mode === a.rappels) ?? "non";
  const calls = Array.isArray(r.appels)
    ? r.appels.flatMap((item) => {
        const c = record(item);
        return typeof c.agent === "string" && typeof c.le === "string"
          ? [{ agent: c.agent, seconds: int(c.secondes), at: c.le }]
          : [];
      })
    : [];
  return {
    plan: typeof r.formule === "string" ? r.formule : null,
    agents: {
      voiceMinutes: int(a.voix_minutes),
      secretary: bool(a.secretaire),
      conversationalQuote: bool(a.devis_conversation),
      advancedAccounting: bool(a.comptable_avance),
      reminders,
      lines: int(a.lignes),
      topUps: bool(a.recharges),
      tenders: bool(a.appels_offres),
      catalogImport: bool(a.import_catalogue),
      priceUpdates: bool(a.prix_a_jour),
      quoteDraft: bool(a.brouillon_devis),
      clientsPro: bool(a.clients_pro),
      situations: bool(a.situations),
      installments: bool(a.paiement_fois),
    },
    month: typeof r.mois === "string" ? r.mois : null,
    includedSeconds: int(r.secondes_incluses),
    usedSeconds: int(r.secondes_utilisees),
    topUpSeconds: int(r.secondes_recharge),
    remainingSeconds: int(r.secondes_restantes),
    assistant: {
      includedSeconds: int(spoken.incluses),
      usedSeconds: int(spoken.utilisees),
      remainingSeconds: int(spoken.restantes),
    },
    questions: parseAssistantQuestions(r.questions),
    calls,
  };
}

export type VoiceGauge = {
  usedMinutes: number;
  includedMinutes: number;
  topUpMinutes: number;
  remainingMinutes: number;
  /** Part des minutes incluses utilisée, de 0 à 1. */
  ratio: number;
  level: "sans_voix" | "ok" | "alerte" | "epuise";
};

export const assistantGauge = (state: AiAgentsState): VoiceGauge =>
  voiceGauge({ ...state.assistant, topUpSeconds: 0 });

export function voiceGauge(
  state: Pick<
    AiAgentsState,
    "includedSeconds" | "usedSeconds" | "topUpSeconds" | "remainingSeconds"
  >,
): VoiceGauge {
  const includedMinutes = Math.floor(state.includedSeconds / 60);
  const gauge = {
    usedMinutes: Math.ceil(state.usedSeconds / 60),
    includedMinutes,
    topUpMinutes: Math.floor(state.topUpSeconds / 60),
    remainingMinutes: Math.floor(state.remainingSeconds / 60),
  };
  if (state.includedSeconds === 0 && state.topUpSeconds === 0) {
    return { ...gauge, ratio: 0, level: "sans_voix" };
  }
  const ratio =
    state.includedSeconds === 0 ? 1 : Math.min(state.usedSeconds / state.includedSeconds, 1);
  const level =
    state.remainingSeconds <= 0 ? "epuise" : ratio >= VOICE_ALERT_RATIO ? "alerte" : "ok";
  return { ...gauge, ratio: Math.round(ratio * 100) / 100, level };
}

export type QuestionsGauge = AssistantQuestions & {
  /** Part utilisée, de 0 à 1. */
  ratio: number;
  level: "ok" | "alerte" | "epuise";
};

/** Où en est l'entreprise de ses questions du mois : prévenue à 80 %, arrêtée à la limite. */
export function questionsGauge(questions: AssistantQuestions): QuestionsGauge {
  const ratio = Math.min(questions.used / questions.included, 1);
  return {
    ...questions,
    ratio: Math.round(ratio * 100) / 100,
    level: questions.remaining <= 0 ? "epuise" : ratio >= VOICE_ALERT_RATIO ? "alerte" : "ok",
  };
}
