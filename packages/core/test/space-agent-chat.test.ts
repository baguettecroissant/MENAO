import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTableDetails } from "../src/agent-quote";
import {
  agentCardDetails,
  agentCardLink,
  agentConfirmable,
  agentDayBreak,
  agentOpening,
  agentStarters,
  agentTextParts,
  agentToConfirm,
  agentTypography,
  askRenewed,
  agentQuestionsLeft,
  createAgentChat,
  readAgentAnswer,
  type AgentBackend,
  type AgentCard,
  type AgentEvents,
  type AgentMessage,
  type AgentThread,
} from "../src/space-agent-chat";
import { exampleAgentBackend } from "../src/space-examples-agent";

const NOW = new Date("2027-01-04T09:30:00Z");
const FAILED = "Impossible pour le moment.";

const card = (id: string, change: Partial<AgentCard> = {}): AgentCard => ({
  id,
  kind: "message",
  args: {},
  view: { titre: "Message", details: [], fait: "Envoyé", bouton: "Envoyer", texte: "Bonjour" },
  status: "a_confirmer",
  reversible: false,
  done_at: null,
  ...change,
});
const answer = (id: string, change: Partial<AgentMessage> = {}): AgentMessage => ({
  id,
  role: "assistante",
  status: "terminee",
  content: "Voilà.",
  result: null,
  created_at: NOW.toISOString(),
  actions: [],
  ...change,
});

/** Base de l'essai : le fil est dans `server.thread`, chaque demande attend `server.reply`. */
function setup(messages: AgentMessage[] = []) {
  const server = {
    thread: { messages, rappels: [], memoire: [] } as AgentThread | null,
    asked: [] as { question: string; chantierId?: string }[],
    settled: [] as unknown[][],
    replies: [] as ((on: AgentEvents) => ReturnType<AgentBackend["ask"]>)[],
  };
  const backend: AgentBackend = {
    load: vi.fn(() => Promise.resolve(server.thread)),
    ask: (body, on) => {
      server.asked.push(body);
      const reply = server.replies.shift();
      return reply ? reply(on) : Promise.resolve("error");
    },
    settle: vi.fn((...args: unknown[]) => {
      server.settled.push(args);
      return Promise.resolve({});
    }),
    edit: vi.fn(() => Promise.resolve(null)),
    forget: vi.fn(() => Promise.resolve()),
    clear: vi.fn(() => Promise.resolve(true)),
  };
  const chat = createAgentChat(backend, { failed: FAILED });
  return { chat, backend, server };
}
/** Laisse passer les promesses déjà tenues. */
const settle = () => vi.advanceTimersByTimeAsync(0);
const good =
  (id: string, content: string, actions: AgentCard[] = []) =>
  (on: AgentEvents) => {
    on.onStart({ question: `${id}-q`, answer: id });
    for (const a of actions) on.onAction({ ...a, message_id: id });
    on.onEnd({ content, result: null, failure: null });
    return Promise.resolve(null);
  };

describe("discussion avec l'assistante (F-422, F-427)", () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));
  afterEach(() => void vi.useRealTimers());

  it("arrête un geste accordé qui n'est pas encore parti (F-510)", async () => {
    const going = card("g1", { status: "programmee", part_le: "2027-01-04T09:40:00Z" });
    const { chat, backend, server } = setup([answer("a1", { actions: [going] })]);
    chat.subscribe(() => {});
    await settle();
    backend.hold = vi.fn(() => Promise.resolve({ status: "a_confirmer" as const }));
    // La base relue dit la même chose.
    server.thread = {
      messages: [answer("a1", { actions: [card("g1")] })],
      rappels: [],
      memoire: [],
    };
    await chat.hold(going);
    expect(backend.hold).toHaveBeenCalledWith("g1");
    expect(chat.view().thread?.messages[0]?.actions[0]?.status).toBe("a_confirmer");
    backend.hold = vi.fn(() => Promise.resolve({ refused: "Déjà parti" }));
    await chat.hold(going);
    expect(chat.refusalOf(going)).toBe("Déjà parti");
  });

  it("dit ce qu'il reste de questions à l'entreprise, à partir de 80 % (F-511)", async () => {
    const { chat, server } = setup();
    const left = () => agentQuestionsLeft(chat.view().thread)?.remaining ?? null;
    // Tel que la base le rend.
    const counter = (utilisees: number) => ({
      incluses: 300,
      utilisees,
      restantes: 300 - utilisees,
    });
    server.thread = { messages: [], rappels: [], memoire: [], questions: counter(238) as never };
    chat.subscribe(() => undefined);
    await settle();
    expect(left()).toBeNull();
    const count = (used: number) => {
      if (server.thread) server.thread = { ...server.thread, questions: counter(used) as never };
    };
    server.replies.push((on) => {
      count(240);
      on.onStart({ question: "q", answer: "a" }, { included: 300, used: 240, remaining: 60 });
      // Dès la question partie, sans attendre la relecture.
      expect(left()).toBe(60);
      on.onEnd({ content: "Voilà", result: null, failure: null });
      return Promise.resolve(null);
    });
    await chat.ask("Mon planning ?");
    expect(left()).toBe(60);
    // Un collègue a posé la dernière entre-temps.
    server.replies.push(() => {
      count(300);
      return Promise.resolve("quota");
    });
    await chat.ask("Et demain ?");
    expect(left()).toBe(0);
    expect(chat.view().failure?.kind).toBe("quota");
  });

  it("dit à l'assistante qu'elle est au téléphone avec lui", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => {});
    await settle();
    server.replies.push(good("a1", "Bonne soirée."));
    await chat.ask("Rien d'autre", undefined, [], true, "appel-1");
    expect(server.asked[0]).toMatchObject({ voix: true, appel: "appel-1" });
  });

  it("envoie les pièces, garde leurs aperçus et les rend quand rien n'est parti", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    const file = { path: "u/1", kind: "photo" as const, name: "Photo", url: "blob:1" };
    // Le fil relu ensuite : le chemin a changé, l'aperçu reste.
    const kept = { id: "f", kind: "photo" as const, clip: null, second: null, name: "Photo" };
    server.replies.push((on) => {
      server.thread = {
        messages: [
          {
            ...answer("a-q", { role: "artisan", content: "Voici une photo." }),
            fichiers: [{ ...kept, path: "u/m/9.jpg", mime: "image/jpeg" }],
          },
          answer("a"),
        ],
        rappels: [],
        memoire: [],
      };
      return good("a", "Joli mur.")(on);
    });
    await chat.ask("", undefined, [file]);
    await settle();
    expect(server.asked[0]).toEqual({
      question: "Voici une photo.",
      fichiers: [{ path: "u/1", kind: "photo", name: "Photo" }],
    });
    expect(chat.view().thread?.messages[0]?.fichiers?.[0]).toMatchObject({
      path: "u/m/9.jpg",
      url: "blob:1",
    });
    await chat.ask("Et celle-ci ?", undefined, [file]);
    expect(chat.view().failure).toMatchObject({ question: "Et celle-ci ?", files: [file] });
  });

  it("lit le fil à la première écoute, et se tait quand elle n'est pas en service", async () => {
    const { chat, backend, server } = setup();
    server.thread = null;
    expect(chat.view().thread).toBeUndefined();
    const stop = chat.subscribe(() => undefined);
    await settle();
    expect(chat.view().thread).toBeNull();
    // Écran quitté puis repris aussitôt : rien à relire.
    stop();
    chat.subscribe(() => undefined);
    chat.refresh();
    await settle();
    expect(backend.load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    chat.refresh();
    expect(backend.load).toHaveBeenCalledTimes(2);
  });

  it("envoie un devis seulement la case cochée, et jamais avec « Tout confirmer »", async () => {
    const view = {
      titre: "Envoyer",
      details: [],
      fait: "Envoyé",
      bouton: "Envoyer",
      accord: "J'ai vérifié",
    };
    const quote = card("g1", { kind: "envoyer_devis", view });
    const message = answer("a1", { actions: [quote, card("g2")] });
    const { chat, backend, server } = setup([message]);
    chat.subscribe(() => undefined);
    await settle();
    expect(agentConfirmable(message, chat.textOf).map((c) => c.id)).toEqual(["g2"]);
    await chat.run(quote);
    expect(server.settled).toEqual([]);
    vi.mocked(backend.load).mockReturnValue(new Promise(() => undefined));
    await chat.run(quote, true);
    expect(server.settled).toMatchObject([["run", { id: "g1", kind: "envoyer_devis" }, "verifie"]]);
    // La case n'est pas un texte : la carte garde ce qu'elle dit.
    expect(chat.view().thread?.messages[0]?.actions[0]).toMatchObject({ status: "faite", view });
  });

  it("remet MENAO d'aplomb dans la demande, et change une carte sur place", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    server.replies.push((on) => {
      on.onStart({ question: "q1", answer: "a1" });
      on.onAction({ ...card("g1"), message_id: "a1" });
      on.onAction({ ...card("g1", { status: "faite" }), message_id: "a1" });
      server.thread = null;
      expect(chat.view().thread?.messages.at(-1)?.actions).toMatchObject([
        { id: "g1", status: "faite" },
      ]);
      on.onEnd({ content: "Fait.", result: null, failure: null });
      return Promise.resolve(null);
    });
    await chat.ask("Un client extérieur à Ménahaut");
    expect(server.asked[0]?.question).toBe("Un client extérieur à MENAO");
  });

  it("ouvre le devis dès qu'il est écrit, la facture une fois créée", () => {
    const link = (ecran: "preparer_devis" | "facture") => ({
      ...card("g").view,
      lien: { ecran, id: "x" },
    });
    expect(agentCardLink(card("g", { view: link("preparer_devis") }))?.ecran).toBe(
      "preparer_devis",
    );
    expect(agentCardLink(card("g", { view: link("facture") }))).toBeNull();
    expect(agentCardLink(card("g", { view: link("facture"), status: "faite" }))?.id).toBe("x");
    expect(agentCardLink(card("g", { view: link("facture"), status: "annulee" }))).toBeNull();
    expect(agentCardLink(card("g", { status: "faite" }))).toBeNull();
  });

  it("ne répète pas à côté du tableau ce qu'il montre", () => {
    const tableau = {
      lignes: [{ nom: "Mitigeur", quantite: "1 u", prix: "180 €", total: "180 €" }],
      reste: 0,
      totaux: [{ nom: "Total TTC", valeur: "198 €", fort: true as const }],
      a_chiffrer: 0,
    };
    const shown = agentTableDetails(tableau, 1);
    const view = { ...card("g").view, details: ["Pour Paule", ...shown], numero: "D-7" };
    expect(agentCardDetails({ ...view, tableau })).toEqual(["N° D-7", "Pour Paule"]);
    expect(agentCardDetails(view)).toEqual(["N° D-7", "Pour Paule", ...shown]);
  });

  it("réessaie une lecture perdue, puis attend le retour sur l'écran", async () => {
    const { chat, backend } = setup();
    vi.mocked(backend.load).mockRejectedValue(new Error("réseau"));
    chat.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(backend.load).toHaveBeenCalledTimes(3);
    expect(chat.view().thread).toBeUndefined();
    vi.mocked(backend.load).mockResolvedValue({ messages: [], rappels: [], memoire: [] });
    chat.refresh();
    await settle();
    expect(chat.view().thread).toEqual({
      messages: [],
      rappels: [],
      memoire: [],
      reglages: null,
    });
  });

  it("montre la demande aussitôt, les étapes, les gestes puis la réponse", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    let finish = (): void => undefined;
    server.replies.push(async (on) => {
      on.onStart({ question: "q1", answer: "a1" });
      on.onStep({ outil: "voir_agenda", sujet: null });
      on.onAction({ ...card("g1", { status: "faite", reversible: true }), message_id: "a1" });
      await new Promise<void>((resolve) => (finish = resolve));
      on.onEnd({ content: "C'est bloqué.", result: null, failure: null });
      return null;
    });
    const asking = chat.ask("  Bloque vendredi  ", "chantier-1");
    await settle();
    expect(server.asked).toEqual([{ question: "Bloque vendredi", chantierId: "chantier-1" }]);
    expect(chat.view()).toMatchObject({
      working: true,
      resuming: false,
      step: { outil: "voir_agenda" },
      // Un geste fait : l'agenda affiché derrière est à relire.
      changes: 1,
    });
    expect(chat.view().thread?.messages.map((m) => [m.id, m.content, m.actions.length])).toEqual([
      ["q1", "Bloque vendredi", 0],
      ["a1", "", 1],
    ]);
    server.thread = {
      messages: [answer("a1", { content: "C'est bloqué." })],
      rappels: [],
      memoire: [],
    };
    finish();
    await asking;
    await settle();
    expect(chat.view()).toMatchObject({ working: false, step: null, failure: null });
    expect(chat.view().thread?.messages.at(-1)?.content).toBe("C'est bloqué.");
  });

  it("garde une demande faite pendant qu'elle travaille, puis l'enchaîne", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    let finish = (): void => undefined;
    server.replies.push(
      async (on) => {
        await new Promise<void>((resolve) => (finish = resolve));
        return good("a1", "Prêt.")(on);
      },
      good("a2", "Envoyé."),
    );
    const first = chat.ask("Écris à Paule");
    await settle();
    void chat.ask("Oui, vas-y", "c2");
    void chat.ask("et bloque lundi", "c2");
    expect(chat.view().waiting).toBe("Oui, vas-y\net bloque lundi");
    finish();
    await first;
    expect(server.asked.map((a) => a.question)).toEqual([
      "Écris à Paule",
      "Oui, vas-y\net bloque lundi",
    ]);
    expect(server.asked[1]?.chantierId).toBe("c2");
    expect(chat.view()).toMatchObject({ waiting: null, working: false });
  });

  it("garde écrite une demande jamais partie, avec ce qui la suivait", async () => {
    const { chat, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    let refuse = (): void => undefined;
    server.replies.push(async () => {
      await new Promise<void>((resolve) => (refuse = resolve));
      return "quota";
    });
    const first = chat.ask("Qui m'a appelé ?");
    void chat.ask("Et hier ?");
    await settle();
    refuse();
    await first;
    expect(chat.view().failure).toEqual({
      kind: "quota",
      question: "Qui m'a appelé ?\nEt hier ?",
      files: [],
      messageId: null,
    });
    expect(chat.view().thread?.messages).toEqual([]);
  });

  it("fil coupé en route : relit la réponse jusqu'à son arrivée", async () => {
    const { chat, backend, server } = setup();
    chat.subscribe(() => undefined);
    await settle();
    server.replies.push((on) => {
      on.onStart({ question: "q1", answer: "a1" });
      server.thread = {
        messages: [answer("a1", { status: "en_cours", content: "" })],
        rappels: [],
        memoire: [],
      };
      return Promise.resolve("error");
    });
    await chat.ask("Résume ma demande");
    await settle();
    expect(chat.view()).toMatchObject({ working: true, resuming: true, failure: null });
    await vi.advanceTimersByTimeAsync(2500);
    server.thread = { messages: [answer("a1")], rappels: [], memoire: [] };
    await vi.advanceTimersByTimeAsync(2500);
    expect(chat.view()).toMatchObject({ working: false, resuming: false });
    // Plus rien n'est relu ensuite.
    const reads = vi.mocked(backend.load).mock.calls.length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(backend.load).toHaveBeenCalledTimes(reads);
  });

  it("une réponse qui ne vient plus au bout de trois minutes n'est plus attendue", async () => {
    const { chat } = setup([
      answer("a1", {
        status: "en_cours",
        created_at: new Date(NOW.getTime() - 4 * 60_000).toISOString(),
      }),
    ]);
    chat.subscribe(() => undefined);
    await settle();
    expect(chat.view().working).toBe(false);
  });

  it("envoie le texte corrigé, et dit pourquoi un geste est refusé", async () => {
    const message = answer("a1", { actions: [card("g1"), card("g2")] });
    const { chat, backend, server } = setup([message]);
    chat.subscribe(() => undefined);
    await settle();
    const [one = card("g1"), two = card("g2")] = message.actions;
    chat.setText(one, "Bonsoir ");
    await chat.keepText(one);
    expect(backend.edit).toHaveBeenCalledWith("g1", "Bonsoir");
    expect(chat.view().thread?.messages[0]?.actions[0]?.view.texte).toBe("Bonsoir");
    await chat.run(one);
    expect(server.settled).toEqual([["run", { id: "g1", kind: "message" }, "Bonsoir"]]);
    expect(chat.view().changes).toBe(1);

    vi.mocked(backend.settle).mockResolvedValueOnce({ refused: "Ce créneau est pris." });
    await chat.run(two);
    expect(chat.refusalOf(two)).toBe("Ce créneau est pris.");
    vi.mocked(backend.settle).mockRejectedValueOnce(new Error("réseau"));
    await chat.run(two);
    expect(chat.refusalOf(two)).toBe(FAILED);
    await chat.drop(two);
    expect(chat.refusalOf(two)).toBeNull();
    // Écarter ne change rien dans l'espace.
    expect(chat.view().changes).toBe(1);
  });

  it("avant une nouvelle demande, enregistre les textes corrigés et écarte les textes vidés", async () => {
    const message = answer("a1", { actions: [card("g1"), card("g2"), card("g3")] });
    const { chat, backend, server } = setup([message]);
    chat.subscribe(() => undefined);
    await settle();
    chat.setText(card("g1"), "Corrigé");
    chat.setText(card("g2"), "   ");
    server.replies.push(good("a2", "C'est parti."));
    await chat.ask("Oui, vas-y");
    expect(backend.edit).toHaveBeenCalledTimes(1);
    expect(backend.edit).toHaveBeenCalledWith("g1", "Corrigé");
    expect(server.settled).toEqual([["drop", { id: "g2", kind: "message" }, undefined]]);
  });

  it("efface la discussion sans toucher aux rappels", async () => {
    const { chat, backend } = setup([answer("a1")]);
    chat.subscribe(() => undefined);
    await settle();
    vi.mocked(backend.clear).mockResolvedValueOnce(false);
    await chat.clear();
    expect(chat.view().thread?.messages).toHaveLength(1);
    await chat.clear();
    expect(chat.view().thread?.messages).toEqual([]);
  });

  it("joue la démonstration de bout en bout, sans rien d'autre que la mémoire", async () => {
    const chat = createAgentChat(
      exampleAgentBackend(() => Promise.resolve()),
      { failed: FAILED },
    );
    chat.subscribe(() => undefined);
    await settle();
    await chat.ask("Rappelle-moi d'appeler Nadia Benali à 18 h 15");
    await settle();
    expect(chat.view().thread?.rappels).toHaveLength(1);
    const reminder = chat.view().thread?.messages.at(-1)?.actions[0] ?? card("x");
    expect(reminder).toMatchObject({ status: "faite", reversible: true });
    await chat.undo(reminder);
    await settle();
    expect(chat.view().thread?.rappels).toEqual([]);

    await chat.ask("Relance mes devis sans réponse");
    await settle();
    const message = chat.view().thread?.messages.at(-1)?.actions[0] ?? card("x");
    expect(message.status).toBe("a_confirmer");
    chat.setText(message, "Bonjour, avez-vous une question ?");
    await chat.run(message);
    await settle();
    expect(chat.view().thread?.messages.at(-1)?.actions[0]).toMatchObject({
      status: "faite",
      view: { texte: "Bonjour, avez-vous une question ?" },
    });
    await chat.ask("Une question qui n'est pas prête");
    expect(chat.view().failure?.kind).toBe("invalid");
  });
});

describe("réponse au fil de l'eau", () => {
  const stream = (...chunks: string[]) => {
    const encoder = new TextEncoder();
    let at = 0;
    return {
      body: {
        getReader: () => ({
          read: () =>
            Promise.resolve(
              at < chunks.length
                ? { done: false, value: encoder.encode(chunks[at++]) }
                : { done: true },
            ),
        }),
      },
    };
  };
  const events = () => {
    const seen: unknown[] = [];
    const on: AgentEvents = {
      onStart: (ids) => seen.push(ids),
      onStep: (step) => seen.push(step),
      onAction: (action) => seen.push(action.id),
      onEnd: (end) => seen.push(end),
    };
    return { seen, on };
  };

  it("recolle les morceaux coupés n'importe où", async () => {
    const { seen, on } = events();
    const failure = await readAgentAnswer(
      stream(
        'data: {"type":"debut","question_id":"q","repo',
        'nse_id":"a"}\n\ndata: {"type":"etape","outil":"voir_avis","sujet":null}\n',
        '\ndata: {"type":"fin","status":"ok","content":"Voilà"}\n\n',
      ),
      on,
    );
    expect(failure).toBeNull();
    expect(seen).toEqual([
      { question: "q", answer: "a" },
      { outil: "voir_avis", sujet: null },
      { content: "Voilà", result: null, failure: null },
    ]);
  });

  it("signale un fil coupé ou une réponse sans contenu lisible", async () => {
    const { on } = events();
    expect(await readAgentAnswer(stream('data: {"type":"debut"}\n\n'), on)).toBe("error");
    expect(await readAgentAnswer({ body: null }, on)).toBe("error");
  });
});

describe("ce que la discussion affiche", () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));
  afterEach(() => void vi.useRealTimers());
  const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
  const view = (messages: AgentMessage[]) => ({
    ...setup(messages).chat.view(),
    thread: { messages, rappels: [], memoire: [] },
  });

  it("s'ouvre sur le point du jour quand la conversation d'avant est finie", () => {
    expect(agentOpening(view([])).brief).toBe(true);
    expect(agentOpening(view([answer("a", { created_at: ago(1) })])).brief).toBe(false);
    const old = agentOpening(view([answer("a", { created_at: ago(3) })]));
    expect([old.brief, old.known.has("a")]).toEqual([true, true]);
  });

  it("compte les gestes à confirmer du jour", () => {
    const actions = [card("g1"), card("g2", { status: "faite" }), card("g3", { kind: "sms" })];
    expect(agentToConfirm(answer("a", { actions }))).toBe(2);
    expect(agentToConfirm(answer("a", { actions, created_at: ago(30) }))).toBe(0);
    expect(agentToConfirm(undefined)).toBe(0);
    const { chat } = setup();
    expect(agentConfirmable(answer("a", { actions }), chat.textOf).map((c) => c.id)).toEqual([
      "g1",
    ]);
    chat.setText(card("g1"), " ");
    expect(agentConfirmable(answer("a", { actions }), chat.textOf)).toEqual([]);
  });

  it("écrit le jour quand il change", () => {
    const list = [answer("a", { created_at: ago(26) }), answer("b"), answer("c")];
    expect(list.map((_, at) => agentDayBreak(list, at))).toEqual([
      "2027-01-03",
      "2027-01-04",
      null,
    ]);
    expect(agentDayBreak([answer("a")], 0)).toBeNull();
  });

  it("propose des demandes selon la place et la journée", () => {
    expect(agentStarters("ouvrier", [])).toEqual(["next", "tomorrow", "note", "remind"]);
    expect(agentStarters("patron", [])).toEqual(["tomorrow", "unpaid", "quotes", "block"]);
    const todo = [{ kind: "avis", count: 1 }] as Parameters<typeof agentStarters>[1];
    expect(agentStarters("patron", todo)[0]).toBe("review");
    // Avis et argent : le patron seulement.
    expect(agentStarters("chef", todo)).toEqual(["tomorrow", "week", "block", "remind"]);
  });

  it("garde l'heure et l'unité ensemble, et rend les numéros à toucher", () => {
    expect(agentTypography("Demain à 18 h 15, 32 m² à voir ?")).toBe(
      "Demain à 18\u00a0h\u00a015, 32\u00a0m² à voir\u00a0?",
    );
    expect(agentTextParts("Rappelez Rose au 06 39 98 01 01, ou demain.")).toEqual([
      { text: "Rappelez Rose au ", phone: null },
      { text: "06 39 98 01 01", phone: "0639980101" },
      { text: ", ou demain.", phone: null },
    ]);
  });
});

describe("askRenewed", () => {
  it("redemande une seule fois, session renouvelée", async () => {
    const ask = vi.fn().mockResolvedValueOnce("forbidden").mockResolvedValueOnce(null);
    const renew = vi.fn().mockResolvedValue(true);
    expect(await askRenewed(ask, renew)).toBeNull();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(renew).toHaveBeenCalledTimes(1);
  });

  it("dit de se reconnecter quand la session ne se renouvelle pas", async () => {
    const ask = vi.fn().mockResolvedValue("forbidden");
    expect(await askRenewed(ask, () => Promise.resolve(false))).toBe("forbidden");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("ne touche pas à la session pour un autre refus", async () => {
    const renew = vi.fn();
    expect(await askRenewed(() => Promise.resolve("busy"), renew)).toBe("busy");
    expect(renew).not.toHaveBeenCalled();
  });
});
