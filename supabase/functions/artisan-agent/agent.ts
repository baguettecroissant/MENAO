// Boucle de l'assistante personnelle (F-422, ADR 0590) : le modèle comprend la demande et choisit
// ses outils ; packages/core contrôle et prépare chaque geste ; la base l'exécute avec les droits de
// la personne. Un geste vers un client attend toujours la confirmation de l'artisan.
import Anthropic from "@anthropic-ai/sdk";
import {
  type AgentHeard,
  hearArtisan,
  hearMeasures,
  hearOwned,
} from "../../../packages/core/src/agent-heard.ts";
import {
  agentMissionText,
  type AgentMissionStep,
  agentSources,
  agentStepsLeft,
  parseAgentMission,
} from "../../../packages/core/src/space-agent-memory.ts";
import { numbersIn, unsourcedFigures } from "../../../packages/core/src/plan-chat-check.ts";
import { sayable, textSoFar } from "../../../packages/core/src/spoken-stream.ts";
import { spokenNumbers } from "../../../packages/core/src/spoken-numbers.ts";
import {
  type AgentAction,
  prepareAgentActions,
} from "../../../packages/core/src/space-agent-actions.ts";
import {
  agentAnswer,
  agentAskedFor,
  type AgentResult,
  agentToolsFor,
  type AgentToolName,
  isAgentRead,
  parseAgentCall,
  spokenEffort,
  withoutAgentRefs,
} from "../../../packages/core/src/space-agent-tools.ts";
import { spellMenao } from "../../../packages/core/src/menao-name.ts";
import type { Assistant } from "../../../packages/core/src/secretary-voice.ts";
import type { TeamPosition } from "../../../packages/core/src/team.ts";
import type { AgentAccount } from "./account.ts";
import { fileBlocks, type FilesDesk, type OpenFile } from "./files.ts";
import { AGENT_GUIDE, agentSelf } from "./rules.ts";

/** Allers-retours avec le modèle ; passé `HURRY_MS`, il doit conclure. */
const MAX_ROUNDS = 12;
const HURRY_MS = 75_000;
const DEADLINE_MS = 125_000;
/** Longue mission : passé ce délai, la suite part dans un autre passage (F-472). */
const RELAY_MS = 92_000;
const MISSION_ROUNDS = 24;
/** Fois où une réponse donnée avant la fin des étapes est rendue. */
const MAX_SENT_BACK = 2;
/** Recherches sur le web, par passage ; une recherche coûte un centime. */
const MAX_SEARCHES = 3;
const SEARCH_TOKENS = 5_000;
const WEB_SEARCH = {
  type: "web_search_20260318",
  name: "web_search",
  max_uses: MAX_SEARCHES,
  allowed_callers: ["direct"],
  user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" },
};
/** Un devis dicté d'une traite, vingt lignes et leurs textes, s'écrit en un seul appel. */
const CALL_MS = 80_000;
const MAX_TOKENS = 12_000;
/** Gestes d'une même demande. */
const MAX_ACTIONS = 12;

export type AgentStep = { outil: AgentToolName | "web_search"; sujet: string | null };
/** Geste enregistré : à confirmer par l'artisan, fait, ou refusé par la base. */
export type AgentDone =
  | {
      ok: true;
      status: "a_confirmer" | "faite";
      reversible: boolean;
      /** Repères de ce qu'il vient de créer, pour enchaîner. */
      learned?: string | null;
    }
  | { ok: false; error: string };
/** Ce qui s'est passé pour chaque geste confirmé ou annulé ; `error` : l'un d'eux est refusé. */
export type AgentSettled = { said: string[]; error: boolean };
export type AgentOutcome =
  | { kind: "answer"; text: string; result: AgentResult }
  /** Mission pas finie : un autre passage la reprend. */
  | { kind: "relay" }
  | { kind: "failed"; reason: "timeout" | "invalid" };
/** Jetons facturés, ramenés au prix d'un jeton d'entrée plein (le cache coûte moins). */
export type AgentUsage = { inputTokens: number; outputTokens: number };

export type AgentTurn = {
  client: Pick<Anthropic, "messages">;
  model: string;
  position: TeamPosition;
  /** La personne choisie par l'artisan (F-459, ADR 0623). */
  who: Assistant;
  account: AgentAccount;
  history: Anthropic.MessageParam[];
  /** Écran regardé et gestes de la dernière réponse. */
  context: string;
  question: string;
  /** Photos, vidéos et documents joints à cette demande, puis de quoi les lire. */
  files?: readonly OpenFile[];
  desk?: Pick<FilesDesk, "pieces" | "ready">;
  /** Demande venue de l'application (`fromApplication`). */
  inApp?: boolean;
  /** Son écran permet de joindre un fichier. */
  joins?: boolean;
  /** Ce que l'artisan a écrit lui-même : sa demande et la précédente. */
  asked: string;
  /** Genres des gestes de la réponse d'avant : « 22 m² » y répond. */
  following: readonly string[];
  /** Ce que l'artisan a dit jusqu'ici, et les montants de ses cartes (`heardBefore`). */
  heard: AgentHeard;
  now: Date;
  usage: AgentUsage;
  /** Enregistre un geste, et l'exécute s'il est direct. */
  act(action: AgentAction): Promise<AgentDone>;
  /** Confirme (accord que l'artisan vient de donner) ou défait un geste déjà enregistré. */
  settle(what: "confirmer" | "annuler", refs: readonly string[]): Promise<AgentSettled>;
  /** Mission reprise d'un passage précédent, avec ce qui y a été fait. */
  mission?: { steps: AgentMissionStep[]; done: string };
  /** Un autre passage peut encore prendre la suite. */
  canRelay?: boolean;
  /** Recherche sur le web ouverte. */
  web?: boolean;
  /** Il l'écoute (F-485) : elle réfléchit moins longtemps, un silence se remarque. */
  spoken?: boolean;
  /** Phrases finies d'une réponse encore en train de s'écrire (F-495) : dites sans attendre la fin. */
  onSay?(text: string): void;
  onMission?(steps: AgentMissionStep[]): Promise<void> | void;
  onStep?(step: AgentStep): void;
};

/** Montants en euros cités par une réponse. */
const AMOUNTS = /\d[\d\s.,\u00a0\u202f]*(?:€|euros?\b)/gi;

/** Une recherche web pousse le modèle à écrire ses renvois en balises : seul le texte reste. */
const uncited = (raw: unknown): unknown => {
  const { texte } = (raw ?? {}) as { texte?: unknown };
  return typeof texte === "string"
    ? { ...(raw as object), texte: texte.replace(/<\/?cite\b[^>]*>/g, "") }
    : raw;
};

/** Dernier bloc du dernier message : ce qui précède est relu depuis le cache au tour suivant. */
function withCache(messages: readonly Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const last = messages.at(-1);
  if (!last || last.role !== "user" || typeof last.content === "string") return [...messages];
  const blocks = last.content.map((block, at, all) =>
    at === all.length - 1 && (block.type === "text" || block.type === "tool_result")
      ? { ...block, cache_control: { type: "ephemeral" as const } }
      : block,
  );
  return [...messages.slice(0, -1), { ...last, content: blocks }];
}

/** Un texte écrit par un client ne peut pas refermer la situation pour parler à la place d'un autre. */
const inert = (text: string) => text.replaceAll("<", "‹").replaceAll(">", "›");

/** Coupure, surcharge ou panne passagère du service ; un délai dépassé ne se rejoue pas. */
export function passing(error: unknown): boolean {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return false;
  if (error instanceof Anthropic.APIConnectionError) return true;
  const status = error instanceof Anthropic.APIError ? error.status : undefined;
  return status === 429 || (typeof status === "number" && status >= 500);
}
const AGAIN_MS = [700, 2_500];
/** Appel au modèle, repris deux fois au plus tant qu'il reste le temps de répondre. */
export async function insist<T>(
  until: number,
  call: (timeout: number) => Promise<T>,
  pauses: readonly number[] = AGAIN_MS,
): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await call(Math.max(1_000, Math.min(CALL_MS, until - Date.now())));
    } catch (error) {
      const pause = pauses[tries];
      if (pause === undefined || !passing(error) || until - Date.now() < 20_000 + pause) {
        throw error;
      }
      await new Promise((done) => setTimeout(done, pause));
    }
  }
}

/** Jetons d'entrée au prix plein : mis en cache 1,25 fois (cinq minutes) ou 2 fois (une heure), relus 0,05. */
function inputOf(usage: Anthropic.Usage): number {
  const written = usage.cache_creation_input_tokens ?? 0;
  const hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return Math.round(
    usage.input_tokens +
      (written - hour) * 1.25 +
      hour * 2 +
      (usage.cache_read_input_tokens ?? 0) * 0.05,
  );
}

/**
 * Deux morceaux : la consigne, la même pour tous les artisans, relue depuis le cache quel que soit
 * celui qui vient de parler (F-505) ; puis ce qui lui est propre, court. La consigne reste une heure en
 * cache : rentable dès cinq artisans environ, un silence de plus de cinq minutes étant fréquent.
 */
const guideOf = (input: Pick<AgentTurn, "who" | "inApp" | "joins">): Anthropic.TextBlockParam[] => [
  { type: "text", text: AGENT_GUIDE, cache_control: { type: "ephemeral", ttl: "1h" } },
  {
    type: "text",
    text: agentSelf(input.who, input.inApp, input.joins),
    cache_control: { type: "ephemeral" },
  },
];
const toolsOf = (position: TeamPosition, web: boolean) =>
  [
    // La réponse arrive mot à mot : elle se dit sans attendre d'être finie.
    ...agentToolsFor(position).map((tool) =>
      tool.name === "repondre" ? { ...tool, eager_input_streaming: true } : tool,
    ),
    ...(web ? [WEB_SEARCH] : []),
  ] as unknown as Anthropic.Tool[];

/**
 * Il ouvre la conversation (F-495) : la consigne est mise en mémoire pendant qu'il parle, sans rien
 * demander au modèle. Sans cela, la première réponse attend plusieurs secondes de plus.
 */
export async function warmAgent(
  input: Pick<AgentTurn, "client" | "model" | "position" | "who" | "inApp" | "joins" | "web">,
): Promise<AgentUsage> {
  const { usage } = await input.client.messages.create(
    {
      model: input.model,
      max_tokens: 0,
      system: guideOf(input),
      tools: toolsOf(input.position, input.web === true),
      thinking: { type: "adaptive" },
      output_config: { effort: "low" },
      messages: [{ role: "user", content: "Bonjour" }],
    },
    { timeout: 20_000, maxRetries: 0 },
  );
  return { inputTokens: inputOf(usage), outputTokens: usage.output_tokens };
}

/** `more` : le résultat est à lire avant de répondre. */
type Ran = { content: string; error?: boolean; more?: boolean };

export async function askAgent(input: AgentTurn): Promise<AgentOutcome> {
  const { account, position } = input;
  const started = Date.now();
  const tools = agentToolsFor(position);
  const system = guideOf(input);
  const messages: Anthropic.MessageParam[] = [
    ...input.history,
    {
      role: "user",
      content: [
        { type: "text", text: `<situation>\n${inert(account.situation)}\n</situation>` },
        ...(input.context ? [{ type: "text" as const, text: inert(input.context) }] : []),
        ...fileBlocks(input.files ?? [], account.refs),
        { type: "text", text: input.question },
        ...(input.mission
          ? [
              {
                type: "text" as const,
                text: inert(
                  `<suite>\nTu as déjà commencé cette demande : ceci est la suite, il n'a rien dit de plus. Étapes :\n${agentMissionText(input.mission.steps)}\n\nGestes déjà faits ou préparés, à ne pas refaire :\n${input.mission.done || "aucun"}\n\nReprends à la première étape qui reste, sans t'arrêter avant la dernière. Ta réponse finale parle de toute la demande.\n</suite>`,
                ),
              },
            ]
          : []),
      ],
    },
  ];
  const known = numbersIn([
    account.situation,
    input.context,
    input.question,
    input.history.map((m) =>
      typeof m.content === "string"
        ? m.content
        : m.content.flatMap((b) => (b.type === "text" ? [b.text] : [])),
    ),
    spokenNumbers(input.question),
  ]);
  const { heard } = input;
  /** Une photo ou un document est sous ses yeux : un chiffre peut en venir. */
  const seeing = (input.desk?.pieces.size ?? 0) > 0;
  heard.files = seeing;
  for (const [id, piece] of input.desk?.pieces ?? []) account.book.fichiers.set(id, piece);
  let actions = 0;
  let returned = false;
  let steps = input.mission?.steps ?? [];
  let sentBack = 0;
  /** Pages trouvées sur le web : adresse et titre. */
  const pages = new Map<string, string>();
  let web = input.web === true;

  const conclude = (raw: unknown): { outcome: AgentOutcome } | { error: string } => {
    const parsed = agentAnswer(uncited(raw), account.refs, account.titleOf, account.addressOf);
    if (!parsed.ok) return parsed;
    const left = agentStepsLeft(steps);
    if (left.length > 0 && sentBack < MAX_SENT_BACK) {
      sentBack++;
      return {
        error: `la demande n'est pas finie, il reste : ${left.map((x) => x.texte).join(" ; ")}. Fais ces étapes maintenant, ou marque-les faites ou bloquées avec etapes, puis réponds`,
      };
    }
    const sources = agentSources((raw as { sources?: unknown })?.sources, pages);
    const doubtful =
      pages.size > 0 ? [] : unsourcedFigures((parsed.text.match(AMOUNTS) ?? []).join("\n"), known);
    if (doubtful.length > 0 && !returned) {
      returned = true;
      return {
        error: `ces montants ne viennent ni de la situation ni d'un outil : ${doubtful.slice(0, 6).join(", ")}. Lis-les avec un outil, ou retire-les.${seeing ? " S'ils sont écrits sur un fichier joint, relis-le et garde-les." : ""}`,
      };
    }
    return {
      outcome: {
        kind: "answer",
        text: parsed.text,
        result: { ...parsed.result, ...(sources.length ? { sources } : {}) },
      },
    };
  };

  /**
   * Suit une réponse qui s'écrit et donne ses phrases finies : texte simple, ou outil `repondre`. Elle
   * doit être seule dans son tour, sans étape qui reste, et chaque montant doit être connu : ce qui
   * est dit ne se reprend pas.
   */
  const follow = () => {
    let raw = "";
    let said = 0;
    let quiet = agentStepsLeft(steps).length > 0 || pages.size > 0;
    let from: "texte" | "outil" | null = null;
    const say = (text: string, closed: boolean) => {
      const end = sayable(text, closed);
      const part = text.slice(said, end);
      if (!part.trim()) return;
      quiet = unsourcedFigures((part.match(AMOUNTS) ?? []).join("\n"), known).length > 0;
      if (quiet) return;
      said = end;
      input.onSay?.(spellMenao(withoutAgentRefs(part)));
    };
    return (event: Anthropic.RawMessageStreamEvent) => {
      if (quiet) return;
      if (event.type === "content_block_start") {
        const { type } = event.content_block;
        if (type === "thinking" || type === "redacted_thinking") return;
        if (from) quiet = true;
        else if (type === "text") from = "texte";
        else if (type === "tool_use" && event.content_block.name === "repondre") from = "outil";
        else quiet = true;
      } else if (event.type === "content_block_delta") {
        if (event.delta.type === "text_delta") say((raw += event.delta.text), false);
        if (event.delta.type !== "input_json_delta") return;
        const now = textSoFar((raw += event.delta.partial_json));
        if (now) say(now.text, now.closed);
      } else if (event.type === "content_block_stop" && from === "texte") say(raw, true);
    };
  };

  async function runTool(name: string, raw: unknown): Promise<Ran> {
    const parsed = parseAgentCall(name, raw, tools);
    if (!parsed.ok) return { content: parsed.error, error: true };
    const { call } = parsed;
    if (call.tool === "etapes") {
      steps = parseAgentMission(call.input.etapes);
      await input.onMission?.(steps);
      return { content: "noté" };
    }
    if (isAgentRead(call.tool)) {
      // Son solde et ses charges ne changent que s'il vient d'en parler, jamais sur le mot d'un client.
      if (call.tool === "voir_tresorerie" && !agentAskedFor("tresorerie", input.asked)) {
        call.input = {};
      }
      const out = await account.read(call);
      input.onStep?.({ outil: call.tool, sujet: out.step });
      numbersIn(out.result, known);
      hearMeasures(heard, out.result);
      if (out.own) hearOwned(heard, out.own);
      if (out.dictated) hearArtisan(heard, out.dictated);
      return { content: inert(out.result), error: out.failed };
    }
    if (call.tool === "confirmer_gestes" || call.tool === "annuler_geste") {
      const list = call.tool === "annuler_geste" ? [call.input.geste] : call.input.gestes;
      const refs = (Array.isArray(list) ? list : [list]).filter(
        (r): r is string => typeof r === "string",
      );
      input.onStep?.({ outil: call.tool, sujet: null });
      const { said, error } = await input.settle(
        call.tool === "annuler_geste" ? "annuler" : "confirmer",
        refs,
      );
      return said.length
        ? { content: said.join("\n"), error }
        : { content: "aucun geste à ce repère", error: true };
    }
    await Promise.all([account.ready(call), input.desk?.ready(call)]);
    const prepared = prepareAgentActions(call, {
      book: account.book,
      refs: account.refs,
      now: input.now,
      heard,
      newId: () => crypto.randomUUID(),
    });
    if (!prepared.ok) return { content: prepared.error, error: true };
    const lines: string[] = [];
    let error = false;
    let more = false;
    for (const wanted of prepared.actions) {
      const action =
        wanted.direct &&
        !wanted.demande &&
        !agentAskedFor(
          wanted.kind,
          input.asked,
          input.following.includes(wanted.kind) ? input.question : "",
          String(wanted.args.texte ?? ""),
        )
          ? { ...wanted, direct: false }
          : wanted;
      if (actions >= MAX_ACTIONS) {
        return { content: "trop de gestes à la fois : fais le reste une autre fois", error: true };
      }
      input.onStep?.({ outil: call.tool, sujet: action.view.titre });
      const done = await input.act(action);
      if (!done.ok) {
        error = true;
        lines.push(`${action.view.titre} : refusé, ${done.error}`);
        continue;
      }
      actions++;
      numbersIn(action.view, known);
      lines.push(
        done.status === "faite"
          ? `${action.view.fait} : fait${done.reversible ? ", annulable" : ""}. ${action.view.details.join(" ; ")}`
          : `${action.view.titre} : préparé, l'artisan doit ${action.view.accord ? "cocher la case puis toucher la carte" : "confirmer sur la carte"}. ${action.view.details.join(" ; ")}`,
        ...(done.learned ? [`Repère : ${done.learned}`] : []),
        ...(action.modele ? [action.modele] : []),
      );
      more ||= Boolean(action.modele ?? (done.status === "faite" && done.learned));
      numbersIn(action.modele ?? "", known);
    }
    return { content: inert(lines.join("\n")), error, more };
  }

  for (let round = 0; round < (steps.length ? MISSION_ROUNDS : MAX_ROUNDS); round++) {
    const left = DEADLINE_MS - (Date.now() - started);
    if (left < 5_000) break;
    if (
      agentStepsLeft(steps).length > 0 &&
      input.canRelay &&
      round > 0 &&
      Date.now() - started > RELAY_MS
    ) {
      return { kind: "relay" };
    }
    const ask = (timeout: number) => {
      const body = {
        model: input.model,
        max_tokens: MAX_TOKENS,
        system,
        tools: toolsOf(position, web),
        thinking: { type: "adaptive" as const },
        output_config: { effort: input.spoken ? spokenEffort(input.question) : "medium" } as const,
        messages: withCache(messages),
      };
      const options = { timeout, maxRetries: 0 };
      if (!input.spoken) return input.client.messages.create(body, options);
      return input.client.messages.stream(body, options).on("streamEvent", follow()).finalMessage();
    };
    const response = await insist(started + DEADLINE_MS, (timeout) =>
      ask(timeout).catch((error) => {
        // Recherche fermée dans le compte : la première demande repart sans elle.
        if (!web || round > 0 || !(error instanceof Anthropic.BadRequestError)) throw error;
        web = false;
        return ask(timeout);
      }),
    );
    const { usage } = response;
    input.usage.inputTokens += inputOf(usage);
    input.usage.outputTokens += usage.output_tokens;
    input.usage.inputTokens += (usage.server_tool_use?.web_search_requests ?? 0) * SEARCH_TOKENS;
    for (const block of response.content) {
      if (block.type !== "web_search_tool_result" || !Array.isArray(block.content)) continue;
      for (const page of block.content) pages.set(page.url, page.title);
      input.onStep?.({ outil: "web_search", sujet: null });
    }
    if (response.stop_reason === "refusal") return { kind: "failed", reason: "invalid" };
    messages.push({ role: "assistant", content: response.content });
    // Recherche encore en route : le même message repart tel quel.
    if (response.stop_reason === "pause_turn") continue;
    const cut = response.stop_reason === "max_tokens";

    const uses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (uses.length === 0) {
      // Réponse en texte seul : gardée telle quelle.
      const texte = response.content
        .flatMap((b) => (b.type === "text" ? [b.text] : []))
        .join("\n")
        .trim();
      const end = cut || !texte ? { error: "" } : conclude({ texte });
      if ("outcome" in end) return end.outcome;
      messages.push({
        role: "user",
        content: [
          {
            type: "text",
            text: end.error || "Réponse coupée : conclus plus court, avec repondre.",
          },
        ],
      });
      continue;
    }

    // Les lectures partent ensemble ; les gestes se font un par un, dans l'ordre demandé.
    const reads = new Map(
      uses
        .filter((u) => !cut && isAgentRead(u.name as AgentToolName))
        .map((u) => [u.id, runTool(u.name, u.input)] as const),
    );
    const content: Anthropic.ContentBlockParam[] = [];
    let clean = !cut && reads.size === 0;
    // La réponse passe en dernier : elle ne vaut que si tout le reste du tour a réussi.
    const ordered = [
      ...uses.filter((u) => u.name !== "repondre"),
      ...uses.filter((u) => u.name === "repondre"),
    ];
    for (const use of ordered) {
      let ran: Ran;
      if (cut) {
        ran = { content: "appel coupé : recommence, plus court", error: true };
      } else if (use.name === "repondre") {
        // Avec des gestes tous réussis, la réponse vaut ; sinon elle attend d'avoir lu leur résultat.
        if (!clean) {
          ran = { content: "lis d'abord les résultats de ce tour, puis réponds", error: true };
        } else {
          const end = conclude(use.input);
          if ("outcome" in end) return end.outcome;
          ran = { content: end.error, error: true };
        }
      } else {
        try {
          ran = await (reads.get(use.id) ?? runTool(use.name, use.input));
        } catch (error) {
          console.error(
            "artisan-agent : outil",
            use.name,
            error instanceof Error ? error.name : "?",
          );
          ran = { content: "impossible pour le moment", error: true };
        }
        if (ran.error || ran.more) clean = false;
      }
      content.push({
        type: "tool_result",
        tool_use_id: use.id,
        ...(ran.error ? { is_error: true } : {}),
        content: ran.content || "vide",
      });
    }
    const more = agentStepsLeft(steps).length > 0;
    if (input.canRelay && more) {
      // La suite se fera dans un autre passage : rien ne presse.
    } else if (Date.now() - started > HURRY_MS || round >= MAX_ROUNDS - 3) {
      content.push({
        type: "text",
        text:
          input.canRelay && steps.length === 0
            ? "Il reste beaucoup à faire ? Donne maintenant la liste avec etapes : tu auras tout le temps de finir. Sinon conclus avec repondre."
            : "Le temps presse : conclus maintenant avec repondre, sur ce que tu as, en disant ce qui reste à faire.",
      });
    }
    messages.push({ role: "user", content });
  }
  return input.canRelay && agentStepsLeft(steps).length > 0
    ? { kind: "relay" }
    : { kind: "failed", reason: "timeout" };
}
