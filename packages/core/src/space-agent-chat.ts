/**
 * La discussion avec l'assistante personnelle (F-422, ADR 0590), la même sur le site et dans
 * l'application (F-427, ADR 0595) : fil, demande au fil de l'eau, demandes qui se suivent, gestes
 * confirmés, annulés ou écartés, reprise après une coupure. Chaque application fournit ses lectures
 * et ses écritures (`AgentBackend`) et n'a plus qu'à dessiner `AgentView`.
 */
import {
  agentAttachmentsFrom,
  agentFilesSentence,
  agentWaitingFiles,
  type AgentAttachment,
  type AgentFile,
  type AgentOutgoing,
} from "./agent-files";
import { agentTableDetails } from "./agent-quote";
import {
  type AssistantQuestions,
  parseAssistantQuestions,
  type QuestionsGauge,
  questionsGauge,
} from "./ai-agents";
import type { TodoItem } from "./artisan-todo";
import { readEvents, type StreamedResponse } from "./event-stream";
import { frenchSpacing } from "./french";
import { spellMenao } from "./menao-name";
import { parisToday } from "./project";
import type { AgentActionView } from "./space-agent-actions";
import {
  type AgentMemoryTopic,
  type AgentMissionStep,
  type AgentNote,
  type AgentPreferences,
  parseAgentMission,
  parseAgentNotes,
  parseAgentPreferences,
} from "./space-agent-memory";
import { AGENT_QUESTION_MAX_LENGTH, type AgentLink, type AgentResult } from "./space-agent-tools";
import type { TeamPosition } from "./team";

// ---------------------------------------------------------------------------
// Ce que rend la base
// ---------------------------------------------------------------------------

export type AgentCard = {
  id: string;
  kind: string;
  args: Record<string, unknown>;
  view: AgentActionView;
  /** « programmee » : accordé, il part dans quelques minutes et s'annule encore (F-510). */
  status: "a_confirmer" | "programmee" | "faite" | "annulee" | "ecartee";
  reversible: boolean;
  done_at: string | null;
  /** Heure du départ. */
  part_le?: string | null;
};
export type AgentMessage = {
  id: string;
  role: "artisan" | "assistante";
  status: "en_cours" | "terminee" | "echec";
  content: string;
  result: AgentResult | null;
  created_at: string;
  actions: AgentCard[];
  /** Photos, vidéos et documents joints (F-466) ; absent sur une base pas encore à jour. */
  fichiers?: AgentFile[];
  /** Dernier signe de vie d'une réponse en cours ; ses étapes ; point du matin ou du soir (F-472). */
  vu?: string | null;
  mission?: AgentMissionStep[] | null;
  moment?: AgentMoment | null;
  /** Appel pendant lequel il s'est dit. */
  appel?: string | null;
  /** Habitude qui l'a écrit : son nom. */
  habitude?: string | null;
};
/** Ce qu'elle dit sans qu'il ait rien demandé : un point, ou une habitude (F-510). */
export type AgentMoment = "matin" | "soir" | "habitude";
export type AgentReminder = {
  id: string;
  texte: string;
  le: string;
  chantier_id: string | null;
  chantier: string | null;
};
export type AgentThread = {
  /** Cette base accepte des photos, des vidéos et des documents (F-466). */
  joindre?: boolean;
  messages: AgentMessage[];
  rappels: AgentReminder[];
  memoire: AgentNote[];
  /** Absent : base pas encore à jour, la mémoire se lit et s'efface seulement. */
  reglages?: AgentPreferences | null;
  /** Questions écrites du mois de l'entreprise (F-511) ; absent sur une base pas encore à jour. */
  questions?: AssistantQuestions | null;
};

// ---------------------------------------------------------------------------
// Réponse au fil de l'eau
// ---------------------------------------------------------------------------

const FAILURES = [
  "quota",
  "busy",
  "occupee",
  "unavailable",
  "forbidden",
  "invalid",
  "fichier",
  "fichier_lourd",
] as const;
export type AgentFailure = (typeof FAILURES)[number] | "timeout" | "error";

/** Refus rendu par la fonction avant de commencer. */
export const agentFailure = (value: { status?: string } | null): AgentFailure =>
  FAILURES.find((s) => s === value?.status) ?? "error";

/**
 * Session périmée ou fermée depuis un autre appareil (F-448) : on la renouvelle, puis on redemande
 * une seule fois. Renouvellement refusé : la personne doit se reconnecter.
 */
export async function askRenewed(
  ask: () => Promise<AgentFailure | null>,
  renew: () => Promise<boolean>,
): Promise<AgentFailure | null> {
  const refused = await ask();
  return refused === "forbidden" && (await renew()) ? ask() : refused;
}

export type AgentStep = { outil: string; sujet: string | null };
export type AgentEvents = {
  onStart(ids: { question: string; answer: string }, questions?: AssistantQuestions | null): void;
  onStep(step: AgentStep): void;
  /** Phrases déjà prêtes d'une réponse qui s'écrit encore (F-495) : à dire sans attendre. */
  onSay?(text: string): void;
  /** Sans message : un geste d'une réponse précédente, confirmé ou annulé d'un mot. */
  onAction(action: AgentCard & { message_id: string | null }): void;
  onMission?(steps: AgentMissionStep[]): void;
  onEnd(end: { content: string; result: AgentResult | null; failure: AgentFailure | null }): void;
};

/**
 * Lit la réponse de la fonction. Rend « error » quand le fil s'est coupé en route : la réponse
 * continue côté serveur et se relit dans le fil.
 */
export async function readAgentAnswer(
  response: StreamedResponse,
  on: AgentEvents,
): Promise<AgentFailure | null> {
  let ended = false;
  await readEvents(response, ({ type, ...event }) => {
    if (type === "debut") {
      on.onStart(
        { question: String(event.question_id), answer: String(event.reponse_id) },
        parseAssistantQuestions(event.questions),
      );
    }
    if (type === "etape") on.onStep(event as AgentStep);
    if (type === "dit") on.onSay?.(String(event.texte ?? ""));
    if (type === "action") on.onAction(event.action as AgentCard & { message_id: string | null });
    if (type === "mission") on.onMission?.(parseAgentMission(event.etapes));
    if (type !== "fin") return false;
    ended = true;
    on.onEnd({
      content: String(event.content ?? ""),
      result: (event.result ?? null) as AgentResult | null,
      failure: event.status === "ok" ? null : event.status === "timeout" ? "timeout" : "error",
    });
    return true;
  });
  return ended ? null : "error";
}

// ---------------------------------------------------------------------------
// Discussion
// ---------------------------------------------------------------------------

/** Questions du mois bientôt ou toutes utilisées : à dire sous la discussion ; sinon null. */
export function agentQuestionsLeft(thread: AgentThread | null | undefined): QuestionsGauge | null {
  const gauge = thread?.questions ? questionsGauge(thread.questions) : null;
  return gauge && gauge.level !== "ok" ? gauge : null;
}

export type AgentAct = "run" | "undo" | "drop";
/** Où en est vraiment le geste (il a pu être confirmé ailleurs), ou le motif du refus. */
export type AgentSettled =
  { status?: AgentCard["status"]; reversible?: boolean } | { refused: string | null };

/** Lectures et écritures de la discussion ; la base vérifie les droits à chaque geste. */
export type AgentBackend = {
  /** `null` : assistante pas en service sur cette base, ou compte sans espace. */
  load(): Promise<AgentThread | null>;
  /** `null` : la réponse est arrivée. */
  ask(
    body: {
      question: string;
      chantierId?: string;
      fichiers?: Omit<AgentOutgoing, "url">[];
      /** Il lui parle et l'écoute (F-485) : sa réponse sera dite à voix haute. */
      voix?: true;
      /** Pendant qu'elle l'appelle pour le point (F-510). */
      appel?: string;
    },
    on: AgentEvents,
  ): Promise<AgentFailure | null>;
  settle(act: AgentAct, card: Pick<AgentCard, "id" | "kind">, text?: string): Promise<AgentSettled>;
  /** Arrête un geste accordé qui n'est pas encore parti ; il redevient à valider. */
  hold?(id: string): Promise<AgentSettled>;
  /** Rend le motif du refus, « » sans motif, ou `null` une fois enregistré. */
  edit(id: string, text: string): Promise<string | null>;
  forget(what: "reminder" | "note", id: string): Promise<void>;
  /** Écrit ou corrige une chose retenue ; rend le motif du refus, ou `null`. */
  saveNote?(id: string | null, text: string, topic: AgentMemoryTopic): Promise<string | null>;
  forgetAll?(): Promise<string | null>;
  setPreferences?(preferences: AgentPreferences): Promise<string | null>;
  /** `false` : rien n'a été effacé. */
  clear(): Promise<boolean>;
};

type ChatState = {
  /** `undefined` : pas encore lu ; `null` : pas en service ici. */
  thread: AgentThread | null | undefined;
  asking: boolean;
  /** Demande qui partira dès la réponse finie. */
  waiting: string | null;
  step: AgentStep | null;
  /** Début de la réponse en cours, quand elle se dit à mesure (F-495) ; « » sinon. */
  saying: string;
  failure: {
    kind: AgentFailure;
    question: string;
    /** Pièces de la demande, à renvoyer avec elle quand elle n'est pas partie. */
    files: readonly AgentOutgoing[];
    /** Réponse interrompue ; `null` : la demande n'est pas partie. */
    messageId: string | null;
  } | null;
  /** Saisie en cours : gardée panneau fermé. */
  draft: string;
  /** Pièces ajoutées à la saisie : gardées elles aussi panneau fermé. */
  attached: readonly AgentAttachment[];
  /** Pièces de la demande qui attend. */
  waitingFiles: readonly AgentOutgoing[];
  /** Textes corrigés sur les cartes, pas encore enregistrés. */
  texts: Readonly<Record<string, string>>;
  /** Motif du dernier refus de chaque geste. */
  refusals: Readonly<Record<string, string | null>>;
  /** Augmente à chaque geste passé : les écrans de l'espace sont à relire. */
  changes: number;
};
export type AgentView = ChatState & {
  working: boolean;
  /** Réponse reprise après une coupure : une nouvelle demande attend qu'elle arrive. */
  resuming: boolean;
};

export type AgentChat = {
  /** Avant toute lecture : ce qu'affiche le serveur, puis la page tant qu'elle n'est pas reprise. */
  initial: AgentView;
  view(): AgentView;
  /** Première écoute : le fil est lu ; plus personne : plus aucune lecture. */
  subscribe(listener: () => void): () => void;
  /** Retour sur l'écran : relit le fil s'il a pu changer ailleurs. */
  refresh(): void;
  ask(
    text: string,
    chantierId?: string,
    files?: readonly AgentOutgoing[],
    spoken?: boolean,
    /** Appel en cours (F-510). */
    call?: string,
  ): Promise<void>;
  /** Relit le fil tout de suite : un appel vient de finir, un geste est parti ailleurs. */
  reload(): Promise<void>;
  setAttached(change: (now: readonly AgentAttachment[]) => readonly AgentAttachment[]): void;
  setDraft(text: string | ((now: string) => string)): void;
  textOf(card: AgentCard): string;
  setText(card: AgentCard, text: string): void;
  keepText(card: AgentCard): Promise<void>;
  refusalOf(card: AgentCard): string | null;
  /** `agreed` : la case de la carte est cochée (envoi d'un devis) ; sans elle, rien ne part. */
  run(card: AgentCard, agreed?: boolean): Promise<void>;
  undo(card: AgentCard): Promise<void>;
  /** Un geste accordé ne part pas finalement. */
  hold(card: AgentCard): Promise<void>;
  drop(card: AgentCard): Promise<void>;
  forget(what: "reminder" | "note", id: string): Promise<void>;
  /** Motif du refus, ou `null` une fois gardé. */
  saveNote(id: string | null, text: string, topic: AgentMemoryTopic): Promise<string | null>;
  forgetAll(): Promise<string | null>;
  setPreferences(preferences: AgentPreferences): Promise<string | null>;
  clear(): Promise<void>;
};

/** Sans signe de vie depuis, une réponse encore « en cours » n'arrivera plus. */
const LOST_MS = 3 * 60_000;
/** Réponse qui continue côté serveur : le fil est relu jusqu'à son arrivée. */
const POLL_MS = 2500;
const STALE_MS = 60_000;
const RETRIES = 2;

/** Ce que la base attend quand la case de la carte est cochée. */
export const AGENT_AGREED = "verifie";

const DONE: Record<AgentAct, AgentCard["status"]> = {
  run: "faite",
  undo: "annulee",
  drop: "ecartee",
};

const isRunning = (m: AgentMessage | undefined) =>
  m?.status === "en_cours" && Date.now() - Date.parse(m.vu ?? m.created_at) < LOST_MS;

const newMessage = (
  id: string,
  role: AgentMessage["role"],
  content: string,
  files: readonly AgentOutgoing[] = [],
): AgentMessage => ({
  id,
  role,
  status: role === "artisan" ? "terminee" : "en_cours",
  content,
  result: null,
  created_at: new Date().toISOString(),
  actions: [],
  fichiers: agentWaitingFiles(files, id),
});

/** Le fil relu garde les aperçus de l'appareil : une photo envoyée ne clignote pas. */
function withPreviews(thread: AgentThread | null, before: readonly AgentMessage[]) {
  const seen = new Map(before.map((m) => [m.id, m.fichiers ?? []]));
  return (
    thread && {
      ...thread,
      messages: thread.messages.map((m) => {
        const old = seen.get(m.id);
        return m.fichiers?.length && old?.length === m.fichiers.length
          ? {
              ...m,
              fichiers: m.fichiers.map((f, at) => {
                const url = old[at]?.url;
                return url ? { ...f, url } : f;
              }),
            }
          : m;
      }),
    }
  );
}

const viewOf = (state: ChatState): AgentView => {
  const running = isRunning(state.thread?.messages.at(-1));
  return { ...state, working: state.asking || running, resuming: !state.asking && running };
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** `failed` : dit sur une carte quand la base refuse sans motif lisible. */
export function createAgentChat(backend: AgentBackend, { failed }: { failed: string }): AgentChat {
  let state: ChatState = {
    thread: undefined,
    asking: false,
    waiting: null,
    step: null,
    saying: "",
    failure: null,
    draft: "",
    attached: [],
    waitingFiles: [],
    texts: {},
    refusals: {},
    changes: 0,
  };
  let view = viewOf(state);
  const listeners = new Set<() => void>();
  // Demande faite pendant qu'elle travaille (« oui, vas-y » dès la carte affichée) : elle suit, avec
  // le chantier regardé à ce moment-là.
  let next: {
    text: string;
    chantierId: string | undefined;
    files: readonly AgentOutgoing[];
    spoken: boolean;
    call: string | undefined;
  } | null = null;
  // Numéro de la dernière lecture partie : une plus ancienne, ou une demande entre-temps, l'annule.
  let reading = 0;
  let readAt = 0;
  let polling = false;

  function set(change: Partial<ChatState>): void {
    state = { ...state, ...change };
    view = viewOf(state);
    for (const listener of listeners) listener();
  }
  const patch = (change: (messages: AgentMessage[]) => AgentMessage[]) => {
    const { thread } = state;
    if (thread) set({ thread: { ...thread, messages: change(thread.messages) } });
  };
  const patchMessage = (id: string, change: (m: AgentMessage) => AgentMessage) =>
    patch((all) => all.map((m) => (m.id === id ? change(m) : m)));
  const patchCard = (id: string, change: Partial<AgentCard>) =>
    patch((all) =>
      all.map((m) =>
        m.actions.some((a) => a.id === id)
          ? { ...m, actions: m.actions.map((a) => (a.id === id ? { ...a, ...change } : a)) }
          : m,
      ),
    );
  const refuse = (id: string, motive: string | null) =>
    set({ refusals: { ...state.refusals, [id]: motive } });
  const changed = () => set({ changes: state.changes + 1 });

  async function reload(attempt = 0): Promise<void> {
    if (state.asking) return;
    const mine = ++reading;
    try {
      const thread = await backend.load();
      if (mine !== reading) return;
      readAt = Date.now();
      set({
        thread: withPreviews(
          thread && {
            ...thread,
            memoire: parseAgentNotes(thread.memoire),
            reglages: parseAgentPreferences(thread.reglages),
            ...(thread.questions && { questions: parseAssistantQuestions(thread.questions) }),
          },
          state.thread?.messages ?? [],
        ),
      });
    } catch {
      if (mine !== reading) return;
      if (attempt < RETRIES) {
        await pause(POLL_MS * (attempt + 1));
        if (mine === reading && listeners.size > 0) await reload(attempt + 1);
        return;
      }
    }
    if (!view.resuming || polling) return;
    polling = true;
    void pause(POLL_MS).then(() => {
      polling = false;
      if (listeners.size > 0) void reload();
    });
  }

  const countQuestions = (questions: AssistantQuestions) => {
    if (state.thread) set({ thread: { ...state.thread, questions } });
  };

  /** Texte de la carte : corrigé, sinon celui de l'assistante. */
  const textOf = (card: AgentCard) => state.texts[card.id] ?? card.view.texte ?? "";

  /** Enregistre un texte corrigé : il partira ainsi, que l'on touche la carte ou dise « oui ». */
  async function keepText(card: AgentCard): Promise<void> {
    const text = textOf(card).trim();
    if (card.status !== "a_confirmer" || !text || text === (card.view.texte ?? "")) return;
    const refused = await backend.edit(card.id, text).catch(() => "");
    if (refused !== null) return refuse(card.id, refused || failed);
    patchCard(card.id, { view: { ...card.view, texte: text } });
  }

  async function ask(
    text: string,
    chantierId?: string,
    files: readonly AgentOutgoing[] = [],
    spoken = false,
    call?: string,
  ): Promise<void> {
    // Dicté au clavier du téléphone : le nom MENAO est remis d'aplomb (F-458).
    const question =
      spellMenao(text.trim()).slice(0, AGENT_QUESTION_MAX_LENGTH) ||
      (files.length > 0 ? agentFilesSentence(files) : "");
    if (!question) return;
    if (state.asking) {
      next = {
        text: next ? `${next.text}\n${question}` : question,
        chantierId,
        files: [...(next?.files ?? []), ...files],
        spoken,
        call,
      };
      return set({ waiting: next.text, waitingFiles: next.files });
    }
    reading++;
    set({ asking: true, step: null, saying: "", failure: null });
    await Promise.all(
      (state.thread?.messages ?? [])
        .flatMap((m) => m.actions)
        .filter((card) => state.texts[card.id] !== undefined && card.status === "a_confirmer")
        // Un message vidé n'est plus à envoyer.
        .map((card) => (textOf(card).trim() ? keepText(card) : settle(card, "drop"))),
    );
    const local = { question: `q-${Date.now()}`, answer: `a-${Date.now()}` };
    let ids = local;
    patch((all) => [
      ...all,
      newMessage(ids.question, "artisan", question, files),
      newMessage(ids.answer, "assistante", ""),
    ]);
    const refused = await backend
      .ask(
        {
          question,
          ...(chantierId && { chantierId }),
          ...(spoken && { voix: true }),
          ...(call && { appel: call }),
          // Même vide : l'assistante sait alors que cet écran permet de joindre un fichier.
          ...((files.length > 0 || state.thread?.joindre) && {
            fichiers: files.map(({ path, kind, name, clip, second }) => ({
              path,
              kind,
              name,
              ...(clip === undefined ? {} : { clip, second: second ?? 0 }),
            })),
          }),
        },
        {
          onStart: (real, questions) => {
            if (questions) countQuestions(questions);
            const before = ids;
            ids = real;
            patchMessage(before.question, (m) => ({ ...m, id: real.question }));
            patchMessage(before.answer, (m) => ({ ...m, id: real.answer }));
          },
          onStep: (step) => set({ step }),
          onSay: (text) => set({ saying: state.saying + text }),
          onAction: ({ message_id, ...card }) => {
            if (message_id)
              patchMessage(message_id, (m) => ({
                ...m,
                actions: [...m.actions.filter((a) => a.id !== card.id), card],
              }));
            else patchCard(card.id, card);
            if (card.status === "faite" || card.status === "annulee") changed();
          },
          onMission: (mission) => patchMessage(ids.answer, (m) => ({ ...m, mission })),
          onEnd: ({ content, result, failure: kind }) => {
            set({ saying: "" });
            patchMessage(ids.answer, (m) => ({
              ...m,
              status: kind ? "echec" : "terminee",
              content,
              result,
            }));
            // Partie avec ses pièces : elles sont dans le fil, « Réessayer » n'en renvoie pas.
            if (kind) set({ failure: { kind, question, files: [], messageId: ids.answer } });
          },
        },
      )
      .catch((): AgentFailure => "error");
    const unsent = refused !== null && ids === local;
    const counted = state.thread?.questions;
    if (refused === "quota" && counted) {
      countQuestions({ ...counted, used: counted.included, remaining: 0 });
    }
    if (unsent) {
      // Jamais partie : la demande reste écrite, avec le motif.
      patch((all) => all.filter((m) => m.id !== local.question && m.id !== local.answer));
      set({
        failure: { kind: refused, question, files, messageId: null },
        // Pièce refusée : la demande revient dans la saisie, où elle se retire.
        ...((refused === "fichier" || refused === "fichier_lourd") && {
          draft: state.draft || question,
          attached: [...agentAttachmentsFrom(files), ...state.attached],
        }),
      });
    }
    const following = next;
    next = null;
    const { failure, draft } = state;
    set({
      asking: false,
      step: null,
      saying: "",
      waiting: null,
      waitingFiles: [],
      // Rien ne passe : « Réessayer » reprend tout.
      ...(following &&
        unsent &&
        failure && {
          failure: {
            ...failure,
            question: `${question}\n${following.text}`,
            files: [...files, ...following.files],
          },
        }),
      // Fil coupé, sa réponse arrive encore : la suite revient dans la saisie.
      ...(following &&
        refused !== null &&
        !unsent && {
          draft: [draft.trim(), following.text].filter(Boolean).join("\n"),
          attached: [...state.attached, ...agentAttachmentsFrom(following.files)],
        }),
    });
    if (following && refused === null) {
      return ask(
        following.text,
        following.chantierId,
        following.files,
        following.spoken,
        following.call,
      );
    }
    void reload();
  }

  /** Écriture de la mémoire ou des réglages : `null` une fois gardée, sinon le motif. */
  const kept = async (write: Promise<string | null> | undefined): Promise<string | null> => {
    const refused = await (write ?? Promise.resolve("")).catch(() => "");
    return refused === null ? null : refused || failed;
  };

  /** Fait, annule ou écarte un geste ; un refus reste écrit sur sa carte. */
  async function settle(
    card: AgentCard,
    act: AgentAct,
    text?: string,
    keep = text !== undefined,
  ): Promise<void> {
    refuse(card.id, null);
    const done = await backend
      .settle(act, { id: card.id, kind: card.kind }, text)
      .catch((): AgentSettled => ({ refused: null }));
    if ("refused" in done) return refuse(card.id, done.refused ?? failed);
    patchCard(card.id, {
      status: done.status ?? DONE[act],
      reversible: done.reversible ?? false,
      ...(keep ? { view: { ...card.view, texte: text } } : {}),
    });
    if (act !== "drop") changed();
    void reload();
  }

  return {
    initial: view,
    view: () => view,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && Date.now() - readAt > STALE_MS) void reload();
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      if (view.resuming || Date.now() - readAt > STALE_MS) void reload();
    },
    ask,
    setDraft: (text) => set({ draft: typeof text === "string" ? text : text(state.draft) }),
    setAttached: (change) => set({ attached: change(state.attached) }),
    textOf,
    setText: (card, text) => set({ texts: { ...state.texts, [card.id]: text } }),
    keepText,
    refusalOf: (card) => state.refusals[card.id] ?? null,
    run(card, agreed = false) {
      if (card.view.accord !== undefined) {
        return agreed ? settle(card, "run", AGENT_AGREED, false) : Promise.resolve();
      }
      const text = textOf(card).trim();
      const edited = card.view.texte !== undefined && text !== card.view.texte;
      return settle(card, "run", edited ? text : undefined);
    },
    undo: (card) => settle(card, "undo"),
    async hold(card) {
      refuse(card.id, null);
      const held = await (backend.hold?.(card.id) ?? Promise.resolve({ refused: null })).catch(
        (): AgentSettled => ({ refused: null }),
      );
      if ("refused" in held) refuse(card.id, held.refused ?? failed);
      else patchCard(card.id, { status: held.status ?? "a_confirmer", part_le: null });
      void reload();
    },
    reload: () => reload(),
    drop: (card) => settle(card, "drop"),
    async forget(what, id) {
      await backend.forget(what, id);
      await reload();
    },
    async saveNote(id, text, topic) {
      const refused = await kept(backend.saveNote?.(id, text.trim(), topic));
      if (refused === null) await reload();
      return refused;
    },
    async forgetAll() {
      const refused = await kept(backend.forgetAll?.());
      if (refused === null) await reload();
      return refused;
    },
    async setPreferences(reglages) {
      const before = state.thread?.reglages;
      const show = (value: AgentPreferences | null | undefined) =>
        state.thread && set({ thread: { ...state.thread, reglages: value } });
      show(reglages);
      const refused = await kept(backend.setPreferences?.(reglages));
      if (refused !== null) show(before);
      return refused;
    },
    async clear() {
      if (!(await backend.clear())) return;
      set({ failure: null });
      patch(() => []);
    },
  };
}

// ---------------------------------------------------------------------------
// Ce que les deux écrans affichent
// ---------------------------------------------------------------------------

/** Au-delà, la conversation d'avant est finie : la discussion s'ouvre sur le point du jour. */
const FRESH_MS = 2 * 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Ouverture de la discussion : les messages déjà là, et le point du jour après eux quand la
 * conversation d'avant est finie.
 */
export function agentOpening(view: AgentView): { known: ReadonlySet<string>; brief: boolean } {
  const messages = view.thread?.messages ?? [];
  const last = messages.at(-1);
  return {
    known: new Set(messages.map((m) => m.id)),
    // Son point du matin ou du soir vaut celui de l'écran.
    brief:
      !view.working &&
      (!last || (!last.moment && Date.now() - Date.parse(last.created_at) > FRESH_MS)),
  };
}

/** Gestes de la dernière réponse qui attendent l'accord ; ceux de la veille ne se signalent plus. */
export function agentToConfirm(message: AgentMessage | undefined): number {
  if (!message || Date.now() - Date.parse(message.created_at) > DAY_MS) return 0;
  return message.actions.filter((a) => a.status === "a_confirmer").length;
}

/**
 * Gestes à confirmer ensemble. À part : un SMS part du téléphone, un devis ou un avenant s'envoie sa case cochée,
 * et un texte vide n'est rien.
 */
export const agentConfirmable = (message: AgentMessage, textOf: AgentChat["textOf"]): AgentCard[] =>
  message.actions.filter(
    (card) =>
      card.status === "a_confirmer" &&
      card.kind !== "sms" &&
      card.view.accord === undefined &&
      (card.view.texte === undefined || !!textOf(card).trim()),
  );

/** Écran que la carte ouvre : le devis dès qu'il est écrit, la facture une fois créée. */
export const agentCardLink = ({ status, view }: AgentCard): AgentLink | null =>
  view.courrier && status === "faite"
    ? { ecran: "courrier", id: view.courrier }
    : view.lien &&
        (status === "faite" || (status === "a_confirmer" && view.lien.ecran !== "facture"))
      ? view.lien
      : null;

/** Lignes de la carte ; ce que son tableau montre déjà ne se répète pas. */
export function agentCardDetails({ details, tableau, numero }: AgentActionView): string[] {
  const shown = tableau ? agentTableDetails(tableau, tableau.lignes.length + tableau.reste) : [];
  return [...(numero ? [`N° ${numero}`] : []), ...details.filter((d) => !shown.includes(d))];
}

/** Jour à écrire au-dessus d'un message, quand il change ; `null` sinon. */
export function agentDayBreak(list: readonly AgentMessage[], at: number): string | null {
  const dayOf = (m: AgentMessage) => parisToday(new Date(m.created_at));
  const message = list[at];
  if (!message) return null;
  const before = list[at - 1];
  const day = dayOf(message);
  return (before ? dayOf(before) !== day : day !== parisToday()) ? day : null;
}

export type AgentStarter =
  | "next"
  | "tomorrow"
  | "note"
  | "remind"
  | "late"
  | "request"
  | "review"
  | "unpaid"
  | "quotes"
  | "week"
  | "block";

/** Demandes à toucher, d'abord celles que la journée appelle. */
export function agentStarters(position: TeamPosition, todo: readonly TodoItem[]): AgentStarter[] {
  if (position === "ouvrier") return ["next", "tomorrow", "note", "remind"];
  const has = (kind: TodoItem["kind"]) => todo.some((item) => item.kind === kind);
  const list: AgentStarter[] = [
    ...(has("rdv") ? (["late"] as const) : []),
    ...(has("demande") ? (["request"] as const) : []),
    ...(position === "patron" && has("avis") ? (["review"] as const) : []),
    "tomorrow",
    ...(position === "patron" ? (["unpaid", "quotes"] as const) : (["week"] as const)),
    "block",
    "remind",
  ];
  return list.slice(0, 4);
}

/** « 8 h », « 18 h 15 », « 32 m² » : ni l'unité ni les minutes ne passent seules à la ligne. */
const UNIT = /(\d) (?=(?:h|min|km|m²|m³|m|€|%)(?![\p{L}\d]))/gu;
const MINUTES = /(\d\u00a0h) (?=\d{2}(?!\d))/g;

/** Texte d'une réponse ou d'une carte de l'assistante, avec ses espaces insécables. */
export const agentTypography = (text: string): string =>
  frenchSpacing(text).replace(UNIT, "$1\u00a0").replace(MINUTES, "$1\u00a0");

const PHONE_NUMBER = /((?:\+33[\s\u00a0.]?|0)[1-9](?:[\s\u00a0.]?\d{2}){4})(?!\d)/g;

/** Texte d'une réponse, coupé autour des numéros de téléphone à toucher. */
export function agentTextParts(text: string): { text: string; phone: string | null }[] {
  return agentTypography(text)
    .split(PHONE_NUMBER)
    .map((part, at) => ({ text: part, phone: at % 2 === 1 ? part.replace(/[^\d+]/g, "") : null }))
    .filter((part) => part.text !== "");
}
