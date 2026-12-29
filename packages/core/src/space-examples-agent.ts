/**
 * L'assistante personnelle dans l'espace d'exemples (F-426, ADR 0594) : des demandes prêtes et leurs
 * réponses, écrites à partir des données que montrent les écrans d'exemple. Les gestes sont préparés
 * par les fonctions de la vraie assistante. Aucun appel à l'IA : la démonstration ne coûte rien,
 * répond toujours et n'enregistre rien.
 */
import { emptyAgentHeard } from "./agent-heard";
import { agentEuros } from "./agent-quote";
import { addDays, minutesToTime, parisDateTime } from "./agenda";
import { tenderGaps, tenderTotals } from "./dpgf-totals";
import { lineTotalHtCents } from "./quote";
import {
  agentDay,
  agentTime,
  emptyAgentBook,
  prepareAgentActions,
  type AgentAction,
  type AgentBook,
} from "./space-agent-actions";
import { AGENT_MEMORY_TOPICS, type AgentMemoryTopic, type AgentNote } from "./space-agent-memory";
import type { AgentBackend, AgentCard, AgentMessage, AgentThread } from "./space-agent-chat";
import { agentFreeSlots } from "./space-agent-context";
import { frenchSpacing } from "./french";
import type { AgentInput, AgentLink, AgentToolName } from "./space-agent-tools";
import {
  EXAMPLE_HOURS,
  EXAMPLE_IDS,
  exampleActivityInput,
  exampleAgendaItems,
  exampleChantiers,
  exampleMessages,
  exampleRequests,
  exampleReviews,
  exampleSecretaryCalls,
  exampleSentQuote,
  exampleTenders,
} from "./space-examples";
import { tenderDaysLeft } from "./tender-board";

export type ExampleAgentReply = {
  /** Travail montré avant la réponse : l'outil et ce sur quoi il porte. */
  steps: { outil: string; sujet: string | null }[];
  answer: string;
  actions: AgentAction[];
  ouvrir: AgentLink[];
  /** Demandes proposées ensuite. */
  next: string[];
};

const NEXT = "Quel est mon prochain rendez-vous ?";
const PHOTO = "Demande-lui une photo du chauffe-eau";
const CALLS = "Qui m'a appelé depuis hier ?";
const CALL_BACK = "Rappelle-moi d'appeler Nadia Benali à 18 h 15";
const REQUEST = "Résume-moi ma dernière demande";
const SLOTS = "Propose-lui deux créneaux de visite";
const QUOTES = "Relance mes devis sans réponse";
const UNPAID = "Qui ne m'a pas encore payé ?";
const CHASE = "Relance-la gentiment";
const REVIEW = "Prépare une réponse à mon dernier avis";
const BLOCK = "Bloque vendredi après-midi";
const HABIT = "Retiens : pas de visite le vendredi après-midi";
const TENDER = "Où en est mon appel d'offres ?";
const PRICE = "Combien je facture quatre WC suspendus ?";
const FUEL = "J'ai pris 45 € de gasoil";

/** Demandes proposées, dans l'ordre ; les premières ouvrent la discussion. */
export const EXAMPLE_AGENT_IDEAS: readonly string[] = [
  NEXT,
  CALLS,
  REQUEST,
  QUOTES,
  UNPAID,
  FUEL,
  REVIEW,
  TENDER,
  BLOCK,
];

/** Ce que l'assistante d'exemple retient déjà. */
export const EXAMPLE_AGENT_NOTES: readonly string[] = ["Pas de dépannage le week-end"];

const HOUR = 3_600_000;

/** « demain à 10 h », « lundi 28 décembre à 10 h ». */
function when(iso: string, now: Date): string {
  const at = parisDateTime(new Date(iso));
  const today = parisDateTime(now).date;
  const day =
    at.date === today
      ? "aujourd'hui"
      : at.date === addDays(today, 1)
        ? "demain"
        : agentDay(at.date, today);
  return `${day} à ${agentTime(minutesToTime(at.minutes))}`;
}

/** Vendredi à venir ; un vendredi, celui de la semaine suivante. */
function nextFriday(today: string): string {
  let day = addDays(today, 1);
  while (new Date(`${day}T12:00:00Z`).getUTCDay() !== 5) day = addDays(day, 1);
  return day;
}

const need = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) throw new Error(`Exemple incomplet : ${what}`);
  return value;
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Réponses de l'assistante d'exemple, à l'instant donné. */
export function exampleAgentReplies(now: Date = new Date()): Record<string, ExampleAgentReply> {
  const today = parisDateTime(now).date;
  const chantiers = exampleChantiers(now);
  const visit = need(
    chantiers.find((c) => c.chantier.id === EXAMPLE_IDS.chantierChauffeEau),
    "visite",
  );
  const soon = when(need(visit.appointment, "rendez-vous").starts_at, now);
  const kitchen = need(
    chantiers.find((c) => c.chantier.id === EXAMPLE_IDS.chantierCuisine),
    "devis envoyé",
  );
  const quote = exampleSentQuote(now);
  const request = need(
    exampleRequests(now).sort((a, b) => b.created_at.localeCompare(a.created_at))[0],
    "demande",
  );
  const review = need(
    exampleReviews(now).find((r) => r.reply === null),
    "avis",
  );
  const activity = exampleActivityInput(now);
  const done = need(
    activity.chantiers.find((c) => c.status === "receptionne"),
    "chantier réceptionné",
  );
  const total = need(
    activity.quotes.find((q) => q.chantierId === done.chantierId),
    "devis du chantier réceptionné",
  ).totalTtcCents;
  const paid = activity.payments
    .filter((p) => p.chantierId === done.chantierId && p.status === "paye")
    .reduce((sum, p) => sum + p.amountCents, 0);
  const due = total - paid;
  const debtor = need(done.clientName, "client à relancer");

  const book: AgentBook = emptyAgentBook();
  for (const c of chantiers) {
    book.chantiers.set(c.chantier.id, {
      id: c.chantier.id,
      title: c.chantier.title,
      client: `${c.client.first_name} ${c.client.last_name}`,
      origin: "menao",
      status: c.chantier.status,
      phone: c.client.phone,
      place: c.adresse,
      visit: c.appointment ? { id: null, startsAt: c.appointment.starts_at, minutes: 60 } : null,
    });
  }
  book.chantiers.set(done.chantierId, {
    id: done.chantierId,
    title: need(done.title, "titre"),
    client: debtor,
    origin: "menao",
    status: done.status,
    phone: null,
    place: null,
    visit: null,
  });
  book.demandes.set(request.id, {
    id: request.id,
    title: request.summary ?? "",
    client: request.client.first_name,
    status: request.status,
  });
  book.avis.set(review.id, { author: review.author_name, replied: false });
  book.impayes.push({ chantierId: done.chantierId, tranche: "solde", cents: due });

  /** Geste préparé comme par la vraie assistante. */
  function act(tool: AgentToolName, input: AgentInput): AgentAction[] {
    const made = prepareAgentActions(
      { tool, input },
      { book, refs: { id: (_kind, ref) => ref }, now, heard: emptyAgentHeard(), newId: () => tool },
    );
    if (!made.ok) throw new Error(`Geste d'exemple refusé : ${made.error}`);
    return made.actions;
  }
  const reply = (
    steps: [outil: string, sujet?: string][],
    answer: string,
    rest: Partial<Omit<ExampleAgentReply, "steps" | "answer">> = {},
  ): ExampleAgentReply => ({
    steps: steps.map(([outil, sujet]) => ({ outil, sujet: sujet ?? null })),
    answer,
    actions: [],
    ouvrir: [],
    next: [],
    ...rest,
  });

  // --- Appels ---
  const calls = exampleSecretaryCalls(now).calls.filter(
    (c) => now.getTime() - Date.parse(c.started_at) < 24 * HOUR,
  );
  const spam = calls.filter((c) => c.outcome === "demarchage").length;
  const said = calls
    .filter((c) => c.outcome !== "demarchage")
    .map((c) => {
      const message = c.secretary_messages[0];
      const booked = message?.appointment_at;
      const who = [c.caller_name, c.city && `(${c.city})`].filter(Boolean).join(" ");
      return `• ${who}${c.outcome === "urgent" ? ", urgent" : ""} : ${small(message?.reason ?? "")}${booked ? ` Rendez-vous posé ${when(booked, now)}.` : ""}`;
    });
  const urgent = need(
    calls.find((c) => c.outcome === "urgent"),
    "appel urgent",
  );
  const callBack = act("rappel", {
    texte: "Appeler Nadia Benali pour l'entretien de sa chaudière",
    date: parisDateTime(now).minutes < 18 * 60 ? today : addDays(today, 1),
    heure: "18:15",
  });

  // --- Créneaux de visite ---
  const slots = agentFreeSlots({
    from: addDays(today, 1),
    to: addDays(today, 10),
    now,
    agenda: {
      items: exampleAgendaItems(now, new Date(now.getTime() + 11 * 24 * HOUR), now),
      hours: EXAMPLE_HOURS,
      absences: [],
    },
    minutes: 60,
    count: 2,
  });

  // --- Appel d'offres ---
  const { tenders, lines } = exampleTenders(now);
  const tender = need(
    tenders.find((x) => x.status === "en_cours"),
    "appel d'offres",
  );
  const posts = lines.map((l) => ({
    kind: l.kind,
    designation: l.designation,
    quantityMilli: l.quantity_milli,
    architectQuantityMilli: l.architect_quantity_milli,
    unitPriceHtCents: l.unit_price_ht_cents,
  }));
  const totals = tenderTotals(posts, 2_000);
  const missing = need(
    posts.find((l) => l.kind === "poste" && l.unitPriceHtCents === null),
    "poste sans prix",
  );
  const toilet = need(
    lines.find((l) => l.designation === "Pose d'un WC suspendu"),
    "WC suspendu",
  );
  const each = need(toilet.unit_price_ht_cents, "prix du WC suspendu");

  const friday = nextFriday(today);
  const written = exampleMessages(kitchen.chantier.id, now).at(-1);
  const gate = exampleMessages(visit.chantier.id, now).at(-1);
  const firstName = kitchen.client.first_name ?? "";

  return {
    [NEXT]: reply(
      [
        ["voir_agenda"],
        ["voir_chantier", visit.chantier.title],
        ["lire_messages", visit.chantier.title],
      ],
      `${capital(soon)}, visite chez ${visit.client.first_name} ${visit.client.last_name} pour le remplacement de son chauffe-eau, ${(visit.adresse ?? "").replace("\n", ", ")}.\n\n${visit.client.first_name} vous a répondu : « ${gate?.body ?? ""} » Et vous aviez noté : « ${visit.appointment?.notes ?? ""} »`,
      {
        ouvrir: [
          { ecran: "chantier", id: visit.chantier.id, titre: visit.chantier.title },
          { ecran: "agenda" },
        ],
        next: [PHOTO],
      },
    ),
    [PHOTO]: reply(
      [["voir_chantier", visit.chantier.title]],
      "Le message est prêt. Corrigez-le si besoin, il part quand vous touchez « Envoyer ».",
      {
        actions: act("envoyer_message", {
          chantier: visit.chantier.id,
          texte: `Bonjour ${visit.client.first_name}, avant ma visite ${soon.startsWith("demain") ? "de" : "du"} ${soon}, pouvez-vous m'envoyer une photo de votre chauffe-eau et de son étiquette ? Je viendrai avec le bon matériel. Merci !`,
        }),
      },
    ),
    [CALLS]: reply(
      [["voir_appels"]],
      `${said.length} appels à suivre :\n${said.join("\n")}\n\n${spam > 0 ? "J'ai aussi écarté un démarchage. " : ""}Je commencerais par ${urgent.caller_name}.`,
      { ouvrir: [{ ecran: "secretaire" }], next: [CALL_BACK] },
    ),
    [CALL_BACK]: reply(
      [],
      `C'est noté, je vous le rappelle ${when(String(callBack[0]?.args.le), now)}.`,
      { actions: callBack },
    ),
    [REQUEST]: reply(
      [["voir_demande", request.summary ?? ""], ["voir_appels"]],
      `${request.client.first_name}, à ${request.ville_nom} : l'eau coule sous l'évier de la cuisine depuis ce matin. L'arrivée d'eau est coupée, la demande est urgente et le budget annoncé est de moins de 1 000 €. C'est dans votre zone.\n\nIl vous reste ${Math.floor((Date.parse(request.expires_at) - now.getTime()) / HOUR)} h pour répondre.`,
      {
        ouvrir: [{ ecran: "demande", id: request.id, titre: request.summary ?? "" }],
        next: [SLOTS],
      },
    ),
    [SLOTS]: reply(
      [["voir_agenda"], ["trouver_creneaux"]],
      `Vous êtes libre à ces deux moments. ${request.client.first_name} choisit, et le rendez-vous s'inscrit tout seul dans votre agenda.`,
      {
        actions: act("proposer_creneaux", {
          demande: request.id,
          creneaux: slots.map((at) => {
            const local = parisDateTime(at);
            return `${local.date} ${minutesToTime(local.minutes)}`;
          }),
        }),
      },
    ),
    [QUOTES]: reply(
      [["voir_argent"], ["lire_messages", kitchen.chantier.title]],
      `Un seul devis attend une réponse : ${kitchen.client.first_name} ${kitchen.client.last_name}, ${small(kitchen.chantier.title)}, ${agentEuros(quote.total_ttc_cents)}, envoyé il y a ${Math.round((now.getTime() - Date.parse(quote.sent_at)) / (24 * HOUR))} jours. Son dernier message : « ${written?.body ?? ""} » J'ai donc écrit une relance légère.`,
      {
        actions: act("envoyer_message", {
          chantier: kitchen.chantier.id,
          texte: `Bonjour ${firstName}, avez-vous pu lire le devis pour la plomberie de votre cuisine ? Si un point est à revoir ou à expliquer, dites-le-moi, je vous réponds dans la journée.`,
        }),
        ouvrir: [{ ecran: "chantier", id: kitchen.chantier.id, titre: kitchen.chantier.title }],
      },
    ),
    [UNPAID]: reply(
      [["voir_argent"]],
      `${debtor} vous doit encore le solde de ${agentEuros(due)} pour le ${small(need(done.title, "titre"))}. Les travaux sont réceptionnés, et l'acompte est payé. Les autres clients sont à jour.`,
      { ouvrir: [{ ecran: "paiements" }], next: [CHASE] },
    ),
    [CHASE]: reply(
      [["voir_argent"]],
      "La relance est prête, avec le lien pour payer. Elle part quand vous la confirmez.",
      { actions: act("relancer", { objet: "paiement", chantier: done.chantierId }) },
    ),
    [REVIEW]: reply(
      [["voir_avis"]],
      `${review.author_name} vous a donné ${review.score} sur 100 : « ${review.comment} » Voici une réponse, à relire avant de la publier.`,
      {
        actions: act("repondre_avis", {
          avis: review.id,
          texte: `Merci ${review.author_name.split(" ")[0]} pour votre confiance et ce retour qui fait plaisir. Si vous avez une question sur votre installation, je reste à votre disposition.`,
        }),
        ouvrir: [{ ecran: "avis" }],
      },
    ),
    [TENDER]: reply(
      [["voir_appels_offres"], ["voir_appels_offres", tender.name]],
      `${tender.name} est à rendre ${agentDay(need(tender.due_on, "remise"), today)}, dans ${tenderDaysLeft(tender.due_on, now)} jours. ${totals.priced} postes sur ${totals.posts} sont chiffrés, pour ${agentEuros(totals.totalHtCents)} HT.\n\nIl reste un poste sans prix : ${small(missing.designation)}. Vous comptez aussi plus de cuivre que l'architecte, soit ${agentEuros(tenderGaps(posts).underestimatedHtCents)} HT de plus.`,
      {
        ouvrir: [{ ecran: "appel_offres", id: tender.id, titre: tender.name }],
        next: [PRICE],
      },
    ),
    [PRICE]: reply(
      [["trouver_prix", "pose d'un WC suspendu"]],
      `${agentEuros(each)} HT l'unité dans votre bibliothèque, fourniture et pose comprises, avec 4 h de travail. Pour quatre : ${agentEuros(lineTotalHtCents(4_000, each))} HT et 16 h.`,
      { ouvrir: [{ ecran: "bibliotheque" }] },
    ),
    [FUEL]: reply(
      [],
      "C'est noté dans vos dépenses. Ajoutez la photo du ticket quand vous l'avez sous la main : la TVA se complète avec.",
      {
        actions: act("noter_depense", { montant: 45, objet: "Gasoil", categorie: "carburant" }),
        ouvrir: [{ ecran: "depenses" }],
      },
    ),
    [BLOCK]: reply(
      [["voir_agenda"]],
      "C'est bloqué : aucun client ne pourra prendre ce moment, ni en ligne ni au téléphone.",
      {
        actions: act("bloquer_creneau", { date: friday, debut: "13:30", fin: "17:30" }),
        next: [HABIT],
      },
    ),
    [HABIT]: reply(
      [],
      "C'est retenu. J'en tiendrai compte chaque fois que je chercherai un créneau pour vous.",
      {
        actions: act("retenir", {
          texte: "Pas de visite le vendredi après-midi",
          sujet: "horaires",
        }),
      },
    ),
  };
}

/** Demandes proposées après une réponse : sa suite d'abord, puis ce qui n'a pas encore été montré. */
export function exampleAgentNext(reply: ExampleAgentReply, asked: ReadonlySet<string>): string[] {
  return [...new Set([...reply.next, ...EXAMPLE_AGENT_IDEAS])]
    .filter((q) => !asked.has(q))
    .slice(0, 3);
}

// ---------------------------------------------------------------------------
// Discussion
// ---------------------------------------------------------------------------

/** Le temps de lire ce qu'elle fait : la vraie met à peu près autant. */
const STEP_MS = 950;
const CARD_MS = 450;

const cardOf = (action: AgentAction, id: string): AgentCard => ({
  id,
  kind: action.kind,
  args: action.args,
  // Texte modifiable : le champ de saisie ne pose pas lui-même les espaces insécables.
  view: { ...action.view, ...(action.view.texte && { texte: frenchSpacing(action.view.texte) }) },
  status: action.direct ? "faite" : "a_confirmer",
  reversible: action.direct,
  done_at: action.direct ? new Date().toISOString() : null,
});

const exampleNote = (
  id: string,
  texte: string,
  sujet: AgentMemoryTopic = "habitude",
): AgentNote => ({
  id,
  texte,
  sujet,
  origine: "dit",
  le: new Date().toISOString(),
  client_id: null,
  chantier_id: null,
  nom: null,
});

/**
 * La base et l'IA de la démonstration, dans la mémoire de l'écran : la même discussion que la vraie
 * (`createAgentChat`), qui repart de zéro à chaque ouverture. `wait` : le temps qui passe.
 */
export function exampleAgentBackend(
  wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
): AgentBackend {
  let thread: AgentThread = {
    messages: [],
    rappels: [],
    memoire: EXAMPLE_AGENT_NOTES.map((texte, i) => exampleNote(`note-${i}`, texte)),
    reglages: { apprendre: true, matin: true, soir: true, heure: 7 },
  };
  let count = 0;

  const without = (id: string) => {
    thread = {
      ...thread,
      rappels: thread.rappels.filter((r) => r.id !== id),
      memoire: thread.memoire.filter((n) => n.id !== id),
    };
  };
  /** Un rappel ou une note se retrouve aussitôt dans ses réglages. */
  const keep = ({ id, kind, args }: AgentCard) => {
    const texte = String(args.texte);
    if (kind === "rappel") {
      const rappel = { id, texte, le: String(args.le), chantier_id: null, chantier: null };
      thread = { ...thread, rappels: [...thread.rappels, rappel] };
    }
    if (kind === "retenir") {
      const sujet = AGENT_MEMORY_TOPICS.find((t) => t === args.sujet);
      thread = { ...thread, memoire: [...thread.memoire, exampleNote(id, texte, sujet)] };
    }
  };
  const cards = (change: (card: AgentCard) => AgentCard) => {
    thread = {
      ...thread,
      messages: thread.messages.map((m) => ({ ...m, actions: m.actions.map(change) })),
    };
  };

  return {
    load: () => Promise.resolve(thread),
    async ask({ question }, on) {
      const reply = exampleAgentReplies()[question];
      if (!reply) return "invalid";
      const id = `exemple-${++count}`;
      const created_at = new Date().toISOString();
      const asked = new Set([...thread.messages.map((m) => m.content), question]);
      on.onStart({ question: `${id}-q`, answer: id });
      if (reply.steps.length === 0) await wait(STEP_MS);
      for (const step of reply.steps) {
        on.onStep(step);
        await wait(STEP_MS);
      }
      const actions: AgentCard[] = [];
      for (const [i, action] of reply.actions.entries()) {
        const card = cardOf(action, `${id}-${i}`);
        actions.push(card);
        on.onAction({ ...card, message_id: id });
        if (action.direct) keep(card);
        await wait(CARD_MS);
      }
      const answer: AgentMessage = {
        id,
        role: "assistante",
        status: "terminee",
        content: reply.answer,
        result: { ouvrir: reply.ouvrir, suggestions: exampleAgentNext(reply, asked) },
        created_at,
        actions,
      };
      thread = {
        ...thread,
        messages: [
          ...thread.messages,
          {
            ...answer,
            id: `${id}-q`,
            role: "artisan",
            content: question,
            result: null,
            actions: [],
          },
          answer,
        ],
      };
      on.onEnd({ content: answer.content, result: answer.result, failure: null });
      return null;
    },
    async settle(act, { id }, text) {
      await wait(CARD_MS);
      const status = act === "run" ? "faite" : act === "undo" ? "annulee" : "ecartee";
      cards((card) =>
        card.id === id
          ? {
              ...card,
              status,
              reversible: false,
              ...(text === undefined ? {} : { view: { ...card.view, texte: text } }),
            }
          : card,
      );
      if (act === "undo") without(id);
      return { status, reversible: false };
    },
    edit(id, texte) {
      cards((card) => (card.id === id ? { ...card, view: { ...card.view, texte } } : card));
      return Promise.resolve(null);
    },
    forget(_what, id) {
      without(id);
      return Promise.resolve();
    },
    saveNote(id, texte, sujet) {
      const written = {
        ...exampleNote(id ?? `ecrit-${++count}`, texte, sujet),
        origine: "ecrit" as const,
      };
      thread = {
        ...thread,
        memoire: id
          ? thread.memoire.map((n) => (n.id === id ? written : n))
          : [...thread.memoire, written],
      };
      return Promise.resolve(null);
    },
    forgetAll() {
      thread = { ...thread, memoire: [] };
      return Promise.resolve(null);
    },
    setPreferences(reglages) {
      thread = { ...thread, reglages };
      return Promise.resolve(null);
    },
    clear() {
      thread = { ...thread, messages: [] };
      return Promise.resolve(true);
    },
  };
}
