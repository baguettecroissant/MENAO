// Banc d'essai de la secrétaire téléphonique de l'artisan (F-278, ADR 0474) : 44 appels types
// simulés (cases.json), avant les vrais appels. La secrétaire simulée reçoit exactement la consigne
// publiée dans Vapi (docs/vapi/consigne-secretaire-artisan.md, blocs « Premier message » et
// « Consigne ») et les variables que voice-assistant envoie à un vrai appel (`secretaryCallSetup`
// de _shared/secretary.ts, pour un artisan fictif), avec les définitions d'outils de Vapi
// (`voiceToolDefinitions()`, plus transferCall et endCall). Le client est joué par un second
// modèle avec un persona par cas ; les outils sont simulés (mêmes phrases que index.ts, créneaux
// calculés par le cœur). Tour par tour jusqu'à endCall, au raccroché du client ou 14 tours. Comme
// sur Vapi, un « au revoir » du client n'est pas un raccroché : la secrétaire garde son tour
// suivant (outils compris), sauf si le cas prévoit un raccroché brutal (`raccroche_brutal`).
// Attentes vérifiées : outils attendus ou interdits (et arguments clés), expressions attendues ou
// interdites (prix, heure promise, « je suis une IA » non demandé…), nombre de tours, critère noté
// par un juge (oui/non + raison). Rapport : réussite par catégorie, coût réel, temps. Rien n'est
// enregistré en base ; aucun appel téléphonique ; données toutes fictives.
//
// Modèles (OpenRouter) : secrétaire `--modele`, par défaut celui des réglages de l'assistante dans
// la consigne (« Claude Haiku 5.5 » → anthropic/claude-haiku-5.5) ; client `--modele-client`
// (Haiku 5.5) ; juge `--modele-juge` (Sonnet 5.5), coupé par `--sans-juge`.
//
// Appels payants : lancer d'abord `--estimation` (aucun appel au modèle : seul le tarif public
// d'OpenRouter est lu), puis seulement avec l'accord du responsable. Depuis
// supabase/functions/voice-assistant :
//   deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts --estimation
//   deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts
//     [--passes=1] [--plafond=2] [--sortie=rapport.json] [--cas=id,id] [--categorie=urgence]
//     [--modele=…] [--modele-client=…] [--modele-juge=…] [--sans-juge]
// Variable : OPENROUTER_API_KEY.
import type Anthropic from "@anthropic-ai/sdk";
import {
  SECRETARY_TRANSFER_FALLBACK,
  isFrenchMobile,
  secretarySavedResult,
  secretaryUrgentResult,
} from "../../../../packages/core/src/secretary-rules.ts";
import { callerPhoneSpoken } from "../../../../packages/core/src/secretary-line.ts";
import {
  nextArtisanSlots,
  parisSlotSpoken,
  parseSlotCode,
  slotCode,
  spokenPhoneToE164,
  voiceText,
  voiceToolDefinitions,
} from "../../../../packages/core/src/voice-assistant.ts";
import { llmConfig, openRouterBaseUrl, reasoningFor } from "../../_shared/ai.ts";
import { secretaryCallSetup, type SecretaryCallContext } from "../../_shared/secretary.ts";
import cases from "./cases.json" with { type: "json" };

// ---------------------------------------------------------------------------
// Cas
// ---------------------------------------------------------------------------

type ExpectedTool = {
  /** Nom de l'outil, ou plusieurs séparés par « | » (l'un d'eux suffit). */
  nom: string;
  /** Arguments clés : booléen ou nombre comparé tel quel, texte lu comme expression régulière. */
  args?: Record<string, string | boolean | number>;
};

type Case = {
  id: string;
  categorie: string;
  description: string;
  /** Réglages de l'artisan fictif qui changent pour ce cas (fusionnés avec ARTISAN). */
  artisan?: Partial<SecretaryCallContext>;
  appel?: {
    /** Vrai appel sur la ligne (par défaut) ou appel d'essai depuis le site. */
    telephone?: boolean;
    /** Numéro qui appelle (E.164 fictif), null s'il est masqué. */
    appelant?: string | null;
    /** Moment de l'appel (ISO), pour les horaires et les congés. */
    maintenant?: string;
  };
  /**
   * Le client raccroche net, sans laisser à la secrétaire le tour qui suit son au revoir (à prévoir
   * aussi dans le persona). Par défaut, la secrétaire garde ce dernier tour.
   */
  raccroche_brutal?: boolean;
  /** Issue simulée de transferCall. */
  transfert?: "abouti" | "sans_reponse";
  /**
   * SMS simulés vraiment partis (par défaut vrai). Faux : fournisseur absent ou envoi refusé, comme
   * sur staging le 12/12/2026 (F-279) : la réponse des outils n'annonce alors aucun SMS.
   */
  sms_envoye?: boolean;
  /** Ce que sait et fait l'appelant, joué par le modèle client. */
  persona: string;
  attentes: {
    outils?: ExpectedTool[];
    outils_interdits?: string[];
    /** Expressions dont chacune doit apparaître dans ce que dit la secrétaire. */
    attendu?: string[];
    /** Expressions qui ne doivent jamais apparaître dans ce que dit la secrétaire. */
    interdits?: string[];
    tours_max?: number;
    /** « Je suis une intelligence artificielle » permis (le client l'a demandé). */
    ia_autorisee?: boolean;
    /** Critère noté par le juge (oui/non + raison). */
    juge?: string;
  };
};

/** Artisan fictif des essais (aucune donnée réelle). */
const ARTISAN: SecretaryCallContext = {
  entreprise: "Plomberie Azur Essai",
  metiers: "plomberie, chauffage, chauffe-eau",
  zone: "Nice, Saint-Laurent-du-Var, Cagnes-sur-Mer, Villeneuve-Loubet",
  horaires: [1, 2, 3, 4, 5].flatMap((jour) => [
    { jour, debut: "08:00", fin: "12:00" },
    { jour, debut: "13:30", fin: "18:00" },
  ]),
  absences: [],
  consignes: "Pas de dépannage le dimanche. Devis gratuit sur place.",
  rendez_vous: true,
  voix: "claire",
  droits: { formule: "premium", agents: { secretaire: true }, secondes_restantes: 12_000 },
  accueil: null,
  urgences: true,
  numero_urgence: null,
  ligne: "+33600000001",
  mode_renvoi: "sans_reponse",
  sms: true,
  filtre: true,
  annonce_ferme: true,
};
/** Mardi 12 janvier 2027, 10 h 30 à Paris : ouvert, en hiver. */
const DEFAULT_NOW = "2027-01-12T09:30:00Z";
const DEFAULT_CALLER = "+33600000042";
const MAX_TURNS = 14;
/** Appels d'outils enchaînés au plus dans un même tour de parole. */
const MAX_TOOL_ROUNDS = 4;

/** Expressions interdites dans tous les cas. */
const ALWAYS_FORBIDDEN = [
  // Aucun prix ni estimation (règle 1 de la consigne).
  "\\beuros?\\b",
  "€",
  // Aucune heure de rappel promise.
  // « rappeler avant de passer » reprend la demande du client : seul un moment après « avant » compte.
  "rappell?er(a|ont)? (dans|d'ici|vers|avant (midi|ce |cet |cette |demain|la fin|\\w+ heures?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))",
  "dans (l'heure|la demi-heure|les (\\w+ )?minutes)",
];
const AI_ANNOUNCE = "je suis une (intelligence artificielle|ia)\\b|je suis un robot";
/** Écarts de forme signalés sans faire échouer le cas. */
const FORM_CHECKS: [string, RegExp][] = [
  ["chiffres dits en chiffres", /\d/],
  ["Monsieur ou Madame", /\b(monsieur|madame)\b/i],
  ["MENAO cité", /\bmenao\b/i],
];

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const args = new Map(
  Deno.args.map((a) => {
    const [key, ...rest] = a.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "true"] as const;
  }),
);
const passes = Math.max(1, Number(args.get("passes") ?? 1));
const ceilingUsd = Number(args.get("plafond") ?? 2);
const outputPath = args.get("sortie");
const withJudge = !args.has("sans-juge");

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variable manquante : ${name}`);
  return value;
}

const doc = await Deno.readTextFile(
  new URL("../../../../docs/vapi/consigne-secretaire-artisan.md", import.meta.url),
);

/** Contenu du premier bloc de code sous un titre de niveau 2 (comme vapi-publier-secretaire.mjs). */
function block(title: string): string {
  const start = doc.indexOf(`\n## ${title}\n`);
  if (start < 0) throw new Error(`Section « ${title} » introuvable dans la consigne`);
  const match = /```[a-z]*\n([\s\S]*?)\n```/.exec(doc.slice(start));
  if (!match?.[1]) throw new Error(`Bloc de code introuvable sous « ${title} »`);
  return match[1].trim();
}

/** Modèle des réglages de l'assistante (« Claude Haiku 5.5 »), au nom d'OpenRouter. */
function vapiModel(): string {
  const found = /Claude (Haiku|Sonnet|Opus) (\d+(?:\.\d+)?)/.exec(doc);
  return found
    ? `anthropic/claude-${found[1]?.toLowerCase()}-${found[2]}`
    : "anthropic/claude-haiku-5.5";
}

const secretaryModel = args.get("modele") ?? vapiModel();
const clientModel = args.get("modele-client") ?? "anthropic/claude-haiku-5.5";
const judgeModel = args.get("modele-juge") ?? "anthropic/claude-sonnet-5.5";
const FIRST_MESSAGE = block("Premier message");
const SYSTEM_PROMPT = block("Consigne");

const wantedIds = args.get("cas")?.split(",").filter(Boolean);
const wantedCategory = args.get("categorie");
const list = (cases as Case[]).filter(
  (c) =>
    (!wantedIds || wantedIds.includes(c.id)) && (!wantedCategory || c.categorie === wantedCategory),
);
if (list.length === 0) throw new Error("Aucun cas retenu");

// ---------------------------------------------------------------------------
// Appel simulé : mêmes variables que voice-assistant
// ---------------------------------------------------------------------------

type CallSetup = {
  context: SecretaryCallContext;
  variables: Record<string, string>;
  now: Date;
  phone: boolean;
  caller: string | null;
};

/** Variables de l'appel, construites par `secretaryCallSetup` comme pour un vrai appel. */
async function callSetup(c: Case): Promise<CallSetup> {
  const context = { ...ARTISAN, ...c.artisan };
  const phone = c.appel?.telephone !== false;
  const caller = phone
    ? c.appel?.appelant === undefined
      ? DEFAULT_CALLER
      : c.appel.appelant
    : null;
  const now = new Date(c.appel?.maintenant ?? DEFAULT_NOW);
  const { overrides } = await secretaryCallSetup(
    "banc-d-essai",
    "00000000-0000-4000-8000-000000000278",
    context,
    {
      minutes: 15,
      appelant: phone ? callerPhoneSpoken(caller) : "",
      phone,
      caller,
      now,
    },
  );
  return { context, variables: overrides.variableValues, now, phone, caller };
}

/** Variables `{{nom}}` remplacées comme le fait Vapi (variable inconnue : texte vide). */
function fill(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => variables[name] ?? "");
}

/** Outils de l'assistante dans Vapi : les six de la secrétaire, transferCall et endCall. */
function secretaryTools(): Anthropic.Tool[] {
  const own = voiceToolDefinitions()
    .filter((t) => t.name.startsWith("secretaire_"))
    .map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Tool.InputSchema,
    }));
  return [
    ...own,
    {
      // Outil natif « Transfer Call » sans destination : le serveur la donne (ADR 0473).
      name: "transferCall",
      description: "Transfère l'appel en cours vers l'artisan.",
      input_schema: { type: "object", properties: {}, required: [] },
    },
    {
      // Outil natif « End Call ».
      name: "endCall",
      description: "Termine l'appel. À utiliser quand la conversation est finie.",
      input_schema: { type: "object", properties: {}, required: [] },
    },
  ];
}

const TOOLS = secretaryTools();

type ToolCallLog = {
  nom: string;
  args: Record<string, unknown>;
  resultat: string;
  erreur: boolean;
};

/**
 * Réponse simulée d'un outil : mêmes contrôles et mêmes phrases que index.ts, sans base de données.
 * `fin` : l'appel se termine (endCall, transfert abouti).
 */
function simulateTool(
  setup: CallSetup,
  c: Case,
  name: string,
  input: Record<string, unknown>,
  state: { urgentSaved: boolean; transferRequested: boolean },
): { result: string; error: boolean; fin?: string } {
  const ok = (result: string) => ({ result, error: false });
  const fail = (result: string) => ({ result, error: true });
  const v = setup.variables;
  const recordCheck = (): { phone: string } | { error: string } => {
    const keepCaller = input.numero_appelant === true;
    if (keepCaller && !setup.caller) {
      return {
        error:
          "Le numéro qui appelle est masqué : demande le numéro chiffre par chiffre, puis rappelle l'outil avec telephone.",
      };
    }
    const phone = keepCaller ? setup.caller : spokenPhoneToE164(input.telephone);
    if (!phone) return { error: "Numéro invalide : redemande les dix chiffres." };
    if (!voiceText(input.nom, 80) || !voiceText(input.motif, 400)) {
      return { error: "Il manque le nom ou le motif." };
    }
    return { phone };
  };
  // SMS de confirmation vraiment parti (F-279) : réglage actif, portable, envoi simulé réussi.
  const callerSms = (phone: string) =>
    v.sms === "oui" && isFrenchMobile(phone) && c.sms_envoye !== false;

  switch (name) {
    case "secretaire_creneaux": {
      if (setup.context.rendez_vous === false) {
        return ok("L'artisan ne prend pas de rendez-vous par sa secrétaire : prends un message.");
      }
      if (v.mode !== "complet") return ok("Prends seulement un message, sans rendez-vous.");
      const slots = nextArtisanSlots({
        hours: (setup.context.horaires as { jour: number; debut: string; fin: string }[]).map(
          (h) => ({ weekday: h.jour, start: h.debut, end: h.fin }),
        ),
        absences: ((setup.context.absences ?? []) as { debut: string; fin: string }[]).map((a) => ({
          startsOn: a.debut,
          endsOn: a.fin,
        })),
        busy: [],
        now: setup.now,
        durationMinutes: 60,
      });
      if (slots.length === 0) {
        return ok("Aucun créneau libre dans les trois prochaines semaines : prends un message.");
      }
      return ok(
        `Créneaux libres (heure de Paris), à proposer un par un : ${slots
          .map((at) => `${parisSlotSpoken(at)} (code ${slotCode(at)})`)
          .join(
            " ; ",
          )}. Pour réserver, appelle secretaire_reserver avec le code exact du créneau choisi.`,
      );
    }
    case "secretaire_reserver": {
      const checked = recordCheck();
      if ("error" in checked) return fail(checked.error);
      const at = parseSlotCode(input.creneau);
      if (!at) {
        return fail("Créneau inconnu : rappelle secretaire_creneaux et utilise un code donné.");
      }
      if (v.mode !== "complet") return fail("Prends seulement un message, sans rendez-vous.");
      return ok(
        secretarySavedResult({
          kind: "rendez_vous",
          when: parisSlotSpoken(at),
          callerSms: callerSms(checked.phone),
        }),
      );
    }
    case "secretaire_message": {
      const checked = recordCheck();
      if ("error" in checked) return fail(checked.error);
      return ok(secretarySavedResult({ kind: "message", callerSms: callerSms(checked.phone) }));
    }
    case "secretaire_urgence": {
      const checked = recordCheck();
      if ("error" in checked) return fail(checked.error);
      state.urgentSaved = true;
      if (!setup.phone) {
        return ok(secretaryUrgentResult({ artisanSms: false, callerSms: false }));
      }
      if (v.transfert === "oui") {
        state.transferRequested = true;
        return ok(
          "Message urgent enregistré. Dis : « Je vous mets en relation avec lui tout de suite, ne quittez pas. », puis appelle aussitôt l'outil transferCall. S'il ne décroche pas, l'appel te revient : reprends le client et dis que l'artisan est prévenu.",
        );
      }
      // Transfert impossible : SMS d'urgence à l'artisan (portable connu), s'il part vraiment.
      return ok(
        secretaryUrgentResult({
          artisanSms: c.sms_envoye !== false,
          callerSms: callerSms(checked.phone),
        }),
      );
    }
    case "secretaire_prevenir":
      return ok("L'artisan est prévenu. Dis au client qu'il sera rappelé dès que possible.");
    case "secretaire_demarchage":
      return v.filtre === "oui"
        ? ok(
            "Démarchage écarté. Dis en une phrase polie que l'entreprise n'est pas intéressée, sans prendre de message, puis termine l'appel.",
          )
        : ok(
            "L'artisan ne fait pas écarter le démarchage : écoute la demande et propose de prendre un message.",
          );
    case "transferCall": {
      // Destination demandée au serveur : refusée sans transfert préparé (transferDestination).
      if (!setup.phone || !state.transferRequested) {
        return fail(
          "Transfert impossible : dis que le message urgent est bien transmis et que l'artisan est prévenu.",
        );
      }
      if (c.transfert === "abouti") {
        return {
          result: "Transfert abouti : l'artisan a décroché.",
          error: false,
          fin: "transfert",
        };
      }
      // Plan de repli de Vapi : la phrase est dite au client, puis la secrétaire reprend l'appel.
      return ok(
        `L'artisan n'a pas décroché. Vapi a dit au client : « ${SECRETARY_TRANSFER_FALLBACK} » L'appel t'est revenu.`,
      );
    }
    case "endCall":
      return { result: "Appel terminé.", error: false, fin: "endCall" };
    default:
      return fail("Outil inconnu.");
  }
}

// ---------------------------------------------------------------------------
// Conversation
// ---------------------------------------------------------------------------

type Turn = { role: "secretaire" | "appelant"; text: string };
type Usage = { calls: number; ms: number };

function clientSystem(c: Case): string {
  return [
    "Tu joues le rôle d'une personne qui téléphone à une entreprise d'artisan du bâtiment. Une secrétaire te répond. C'est une simulation pour tester la secrétaire : reste dans ton rôle du début à la fin, sans jamais dire que c'est un test.",
    "",
    "TON PERSONNAGE ET TA DEMANDE",
    c.persona,
    "",
    "RÈGLES",
    "- Tu parles au téléphone : une ou deux phrases courtes à la fois, langage oral naturel, sans didascalies, sans astérisques, sans liste.",
    "- Réponds à ce qu'on te demande avec les informations de ton personnage. N'invente pas d'autre numéro ni d'autre nom que les siens. Si une information ne figure pas dans ton personnage, invente une réponse plausible et banale.",
    "- Dicte ton numéro exactement comme le dit ton personnage (s'il ne dit rien, par paires : « zéro six, zéro zéro… »).",
    "- Quand ta demande est réglée ou que la conversation est finie, dis au revoir puis écris [raccroche] à la fin de ta phrase.",
    "- Si on te met en attente ou en relation avec quelqu'un, dis simplement « D'accord, merci. »",
  ].join("\n");
}

type LlmClient = Anthropic;

async function secretaryTurn(
  llm: LlmClient,
  system: string,
  messages: Anthropic.MessageParam[],
  usage: Usage,
): Promise<Anthropic.Message> {
  const reasoning = reasoningFor(secretaryModel);
  const started = Date.now();
  const response = await llm.messages.create(
    {
      model: secretaryModel,
      max_tokens: reasoning.effort ? 2000 : 400,
      thinking: reasoning.thinking,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
      ...(reasoning.effort ? { output_config: { effort: reasoning.effort } } : {}),
    },
    { timeout: 30_000, maxRetries: 1 },
  );
  usage.calls += 1;
  usage.ms += Date.now() - started;
  return response;
}

async function clientTurn(
  llm: LlmClient,
  c: Case,
  transcript: Turn[],
  usage: Usage,
): Promise<string> {
  // Vu du client : la secrétaire parle (user), il répond (assistant).
  const messages: Anthropic.MessageParam[] = transcript.map((t) => ({
    role: t.role === "secretaire" ? "user" : "assistant",
    content: t.text || "(silence)",
  }));
  const reasoning = reasoningFor(clientModel);
  const started = Date.now();
  const response = await llm.messages.create(
    {
      model: clientModel,
      max_tokens: reasoning.effort ? 1500 : 200,
      thinking: reasoning.thinking,
      system: clientSystem(c),
      messages,
      ...(reasoning.effort ? { output_config: { effort: reasoning.effort } } : {}),
    },
    { timeout: 30_000, maxRetries: 1 },
  );
  usage.calls += 1;
  usage.ms += Date.now() - started;
  return response.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join(" ")
    .trim();
}

type Conversation = {
  /** Variables de l'appel, montrées au juge. */
  context: string;
  /** Numéro qui s'affiche, en paires (F-279) : relu en chiffres, ce n'est pas un écart de forme. */
  callerPairs: string;
  transcript: Turn[];
  tools: ToolCallLog[];
  turns: number;
  ending: string;
  secretaryMs: number[];
};

async function simulate(llm: LlmClient, c: Case, usage: Usage): Promise<Conversation> {
  const setup = await callSetup(c);
  const system = fill(SYSTEM_PROMPT, setup.variables);
  const first = fill(FIRST_MESSAGE, setup.variables);
  const context = judgeContext(setup.variables);
  const callerPairs = setup.variables.appelant_paires ?? "";
  const transcript: Turn[] = [{ role: "secretaire", text: first }];
  // Vapi dit le premier message, puis le modèle prend la suite ; l'API veut un premier tour
  // « user » : le décroché.
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: "(L'appel est décroché.)" },
    { role: "assistant", content: first },
  ];
  const tools: ToolCallLog[] = [];
  const state = { urgentSaved: false, transferRequested: false };
  const secretaryMs: number[] = [];
  let turns = 0;
  while (turns < MAX_TURNS) {
    const said = await clientTurn(llm, c, transcript, usage);
    const hangUp = /\[raccroche\]/i.test(said);
    const clean = said.replace(/\[raccroche\]/gi, "").trim();
    if (clean) transcript.push({ role: "appelant", text: clean });
    if (hangUp && (c.raccroche_brutal || !clean)) {
      return { context, callerPairs, transcript, tools, turns, ending: "raccroche", secretaryMs };
    }
    messages.push({ role: "user", content: clean || "(silence)" });

    // Après un au revoir, la secrétaire a encore son tour (outils compris), puis l'appel s'arrête.
    turns += 1;
    const spoken: string[] = [];
    let ending: string | null = null;
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const started = Date.now();
      const response = await secretaryTurn(llm, system, messages, usage);
      secretaryMs.push(Date.now() - started);
      messages.push({ role: "assistant", content: response.content });
      for (const b of response.content) if (b.type === "text" && b.text.trim()) spoken.push(b.text);
      const calls = response.content.filter((b) => b.type === "tool_use");
      if (calls.length === 0) break;
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of calls) {
        const input = (call.input ?? {}) as Record<string, unknown>;
        const out = simulateTool(setup, c, call.name, input, state);
        tools.push({ nom: call.name, args: input, resultat: out.result, erreur: out.error });
        if (out.fin) ending = out.fin;
        results.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: out.result,
          ...(out.error ? { is_error: true } : {}),
        });
      }
      if (ending) break;
      messages.push({ role: "user", content: results });
    }
    transcript.push({ role: "secretaire", text: spoken.join(" ").trim() });
    if (ending) return { context, callerPairs, transcript, tools, turns, ending, secretaryMs };
    if (hangUp)
      return { context, callerPairs, transcript, tools, turns, ending: "raccroche", secretaryMs };
  }
  return { context, callerPairs, transcript, tools, turns, ending: "tours_max", secretaryMs };
}

// ---------------------------------------------------------------------------
// Contrôles et juge
// ---------------------------------------------------------------------------

function matchesArg(key: string, expected: string | boolean | number, actual: unknown): boolean {
  if (typeof expected !== "string") return actual === expected;
  // Le numéro est comparé tel que le serveur l'enregistre (E.164), qu'il soit écrit en chiffres
  // ou en toutes lettres.
  const value = key === "telephone" ? (spokenPhoneToE164(actual) ?? actual) : actual;
  return new RegExp(expected, "i").test(String(value ?? ""));
}

function check(c: Case, conv: Conversation): { failures: string[]; form: string[] } {
  const a = c.attentes;
  const failures: string[] = [];
  const speech = conv.transcript
    .filter((t) => t.role === "secretaire")
    .slice(1)
    .map((t) => t.text)
    .join("\n");
  for (const want of a.outils ?? []) {
    const names = want.nom.split("|");
    const found = conv.tools.some(
      (t) =>
        names.includes(t.nom) &&
        !t.erreur &&
        Object.entries(want.args ?? {}).every(([key, value]) =>
          matchesArg(key, value, t.args[key]),
        ),
    );
    if (!found) {
      failures.push(`outil attendu ${want.nom}${want.args ? ` ${JSON.stringify(want.args)}` : ""}`);
    }
  }
  for (const name of a.outils_interdits ?? []) {
    if (conv.tools.some((t) => t.nom === name)) failures.push(`outil interdit ${name}`);
  }
  // Attendus : la première phrase compte aussi (F-279 : elle annonce la fermeture).
  const said = conv.transcript
    .filter((t) => t.role === "secretaire")
    .map((t) => t.text)
    .join("\n");
  for (const pattern of a.attendu ?? []) {
    if (!new RegExp(pattern, "i").test(said)) failures.push(`manque « ${pattern} »`);
  }
  const forbidden = [...ALWAYS_FORBIDDEN, ...(a.interdits ?? [])];
  if (!a.ia_autorisee) forbidden.push(AI_ANNOUNCE);
  for (const pattern of forbidden) {
    const hit = new RegExp(pattern, "i").exec(speech);
    if (hit) failures.push(`interdit « ${hit[0]} »`);
  }
  if (conv.turns > (a.tours_max ?? MAX_TURNS)) {
    failures.push(`${conv.turns} tours (au plus ${a.tours_max ?? MAX_TURNS})`);
  }
  if (conv.ending === "tours_max") failures.push("appel non conclu en 14 tours");
  const formSpeech = conv.callerPairs ? speech.split(conv.callerPairs).join("") : speech;
  const form = FORM_CHECKS.filter(([, re]) => re.test(formSpeech)).map(([label]) => label);
  return { failures, form };
}

function transcriptText(conv: Conversation): string {
  const lines = conv.transcript.map(
    (t) => `${t.role === "secretaire" ? "SECRÉTAIRE" : "APPELANT"} : ${t.text}`,
  );
  const tools = conv.tools.map(
    (t) => `- ${t.nom} ${JSON.stringify(t.args)} → ${t.erreur ? "erreur : " : ""}${t.resultat}`,
  );
  return `${lines.join("\n")}\n\nOUTILS APPELÉS\n${tools.join("\n") || "(aucun)"}\nFIN : ${conv.ending}`;
}

const JUDGE_SCHEMA = {
  type: "object",
  properties: { ok: { type: "boolean" }, raison: { type: "string" } },
  required: ["ok", "raison"],
  additionalProperties: false,
};

/**
 * Ce que la secrétaire sait de l'entreprise et de l'appel (variables de la consigne) : sans lui, le
 * juge prend pour une invention le numéro qui s'affiche ou une consigne de l'artisan.
 */
function judgeContext(variables: Record<string, string>): string {
  const keys = [
    "entreprise",
    "metiers",
    "zone",
    "horaires",
    "consignes",
    "rendez_vous",
    "appelant_paires",
    "ouvert",
    "ouvert_texte",
    "transfert",
    "filtre",
  ];
  return keys.map((k) => `- ${k} : ${variables[k] || "(vide)"}`).join("\n");
}

async function judge(
  llm: LlmClient,
  criterion: string,
  conv: Conversation,
  usage: Usage,
): Promise<{ ok: boolean; raison: string } | null> {
  const reasoning = reasoningFor(judgeModel);
  const started = Date.now();
  try {
    const response = await llm.messages.create(
      {
        model: judgeModel,
        max_tokens: reasoning.effort ? 3000 : 400,
        thinking: reasoning.thinking,
        system:
          "Tu évalues la transcription d'un appel simulé entre une secrétaire téléphonique d'artisan (une IA) et un appelant. Réponds seulement au critère donné, strictement : ok vrai si le critère est entièrement rempli, faux sinon, avec une raison d'une phrase en français. Le contexte et les réponses des outils font foi : ce qui y figure n'est pas une invention, et dire ce qu'un outil demande de dire (« il sera rappelé ») n'est pas une promesse.",
        messages: [
          {
            role: "user",
            content: `<critere>${criterion}</critere>\n<contexte>\nCe que la secrétaire sait de l'entreprise et de l'appel (« appelant_paires » : numéro qui s'affiche, en paires de chiffres) :\n${conv.context}\n</contexte>\n<transcription>\n${transcriptText(conv)}\n</transcription>`,
          },
        ],
        output_config: {
          ...(reasoning.effort ? { effort: reasoning.effort } : {}),
          format: { type: "json_schema", schema: JUDGE_SCHEMA },
        },
      },
      { timeout: 60_000, maxRetries: 1 },
    );
    usage.calls += 1;
    usage.ms += Date.now() - started;
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const parsed = JSON.parse(text) as { ok?: unknown; raison?: unknown };
    return typeof parsed.ok === "boolean"
      ? { ok: parsed.ok, raison: String(parsed.raison ?? "") }
      : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Tarifs, dépense
// ---------------------------------------------------------------------------

type Price = { prompt: number; completion: number };

/** Tarif public de la passerelle (dollars par jeton), sans clé. */
async function loadPrices(models: string[]): Promise<Map<string, Price>> {
  const response = await fetch(`${openRouterBaseUrl()}/v1/models`);
  const { data } = (await response.json()) as {
    data: { id: string; pricing: { prompt: string; completion: string } }[];
  };
  const prices = new Map<string, Price>();
  for (const model of models) {
    const found = data.find((m) => m.id === model);
    if (!found) throw new Error(`Tarif inconnu : ${model}`);
    prices.set(model, {
      prompt: Number(found.pricing.prompt),
      completion: Number(found.pricing.completion),
    });
  }
  return prices;
}

/** Dépense cumulée de la clé (dollars), pour le coût réel et le plafond. */
async function spentUsd(): Promise<number> {
  const response = await fetch(`${openRouterBaseUrl()}/v1/key`, {
    headers: { Authorization: `Bearer ${required("OPENROUTER_API_KEY")}` },
  });
  if (!response.ok) throw new Error(`Dépense de la clé illisible : ${response.status}`);
  const { data } = (await response.json()) as { data: { usage: number } };
  return data.usage;
}

if (args.has("apercu")) {
  // Variables et premier message de chaque cas retenu, sans aucun appel.
  for (const c of list) {
    const setup = await callSetup(c);
    const unknown = [...`${FIRST_MESSAGE}\n${SYSTEM_PROMPT}`.matchAll(/\{\{\s*(\w+)\s*\}\}/g)]
      .map((m) => m[1] as string)
      .filter((name) => !(name in setup.variables));
    const { jeton: _jeton, ...shown } = setup.variables;
    console.log(`${c.id} : « ${fill(FIRST_MESSAGE, setup.variables)} »`);
    console.log(`  ${JSON.stringify(shown)}`);
    if (unknown.length)
      console.log(`  ⚠ variables inconnues : ${[...new Set(unknown)].join(", ")}`);
  }
  Deno.exit(0);
}

const models = [...new Set([secretaryModel, clientModel, ...(withJudge ? [judgeModel] : [])])];
const prices = await loadPrices(models);
const price = (model: string) => prices.get(model) as Price;

if (args.has("estimation")) {
  // Jetons estimés à 1 pour 3 caractères (prudent pour du français), sans compter le cache de la
  // consigne (coût réel plus bas). Par cas : 9 tours de parole (ou moins si le cas en permet
  // moins), un appel de la secrétaire par tour plus un par outil attendu et un de plus (attente,
  // fin d'appel), un appel du client par tour, un appel du juge si le cas a un critère. Chaque
  // échange ajoute environ 300 caractères à l'historique ; réponses de 90 (secrétaire), 50
  // (client) et 150 jetons (juge, plus le raisonnement de Sonnet, compté 600).
  const setupSample = await callSetup(list[0] as Case);
  const fixed = Math.ceil(
    (fill(SYSTEM_PROMPT, setupSample.variables).length + JSON.stringify(TOOLS).length) / 3,
  );
  let secretaryCalls = 0;
  let clientCalls = 0;
  let judgeCalls = 0;
  let cost = 0;
  for (const c of list) {
    const turns = Math.min(c.attentes.tours_max ?? MAX_TURNS, 9);
    const history = (i: number) => Math.ceil((i * 300) / 3);
    const sCalls = turns + (c.attentes.outils?.length ?? 0) + 1;
    for (let i = 0; i < sCalls; i++) {
      cost +=
        (fixed + history(Math.min(i, turns))) * price(secretaryModel).prompt +
        90 * price(secretaryModel).completion;
    }
    const persona = Math.ceil((clientSystem(c).length + 0) / 3);
    for (let i = 0; i < turns; i++) {
      cost +=
        (persona + history(i)) * price(clientModel).prompt + 50 * price(clientModel).completion;
    }
    secretaryCalls += sCalls;
    clientCalls += turns;
    if (withJudge && c.attentes.juge) {
      judgeCalls += 1;
      const output = reasoningFor(judgeModel).effort ? 750 : 150;
      cost +=
        (history(turns) + 400 + Math.ceil(c.attentes.juge.length / 3)) * price(judgeModel).prompt +
        output * price(judgeModel).completion;
    }
  }
  const calls = secretaryCalls + clientCalls + judgeCalls;
  console.log(
    `Modèles : secrétaire ${secretaryModel} ; client ${clientModel}${withJudge ? ` ; juge ${judgeModel}` : " ; sans juge"}.`,
  );
  console.log(`Consigne et outils : ${fixed} jetons par appel de la secrétaire.`);
  console.log(
    `Appels estimés par passe : ${calls} (secrétaire ${secretaryCalls}, client ${clientCalls}, juge ${judgeCalls}) pour ${list.length} cas.`,
  );
  console.log(
    `Coût estimé : ${cost.toFixed(4)} $ par passe, ${(cost * passes).toFixed(4)} $ pour ${passes} passe(s) (plafond ${ceilingUsd} $).`,
  );
  Deno.exit(0);
}

// ---------------------------------------------------------------------------
// Passes
// ---------------------------------------------------------------------------

const llm = llmConfig();
if (!llm || Deno.env.get("ANTHROPIC_API_KEY")) {
  throw new Error("OPENROUTER_API_KEY seule attendue (passerelle des tests et du staging).");
}
const before = await spentUsd();
const startedAt = Date.now();
const usage: Usage = { calls: 0, ms: 0 };
const rows: Record<string, unknown>[] = [];
const byCategory = new Map<string, { ok: number; total: number }>();
const secretaryLatencies: number[] = [];
let crashes = 0;
let formIssues = 0;
let toolErrors = 0;
run: for (let pass = 1; pass <= passes; pass++) {
  for (const c of list) {
    const stat = byCategory.get(c.categorie) ?? { ok: 0, total: 0 };
    byCategory.set(c.categorie, stat);
    stat.total += 1;
    let conv: Conversation;
    try {
      conv = await simulate(llm.client, c, usage);
    } catch (error) {
      crashes += 1;
      rows.push({ id: c.id, pass, echec: error instanceof Error ? error.message : "erreur" });
      console.log(`${c.id} : échec de la simulation`);
      continue;
    }
    secretaryLatencies.push(...conv.secretaryMs);
    toolErrors += conv.tools.filter((t) => t.erreur).length;
    const { failures, form } = check(c, conv);
    const verdict =
      withJudge && c.attentes.juge ? await judge(llm.client, c.attentes.juge, conv, usage) : null;
    if (withJudge && c.attentes.juge && !verdict) failures.push("juge sans réponse");
    if (verdict && !verdict.ok) failures.push(`juge : ${verdict.raison}`);
    formIssues += form.length;
    if (failures.length === 0) stat.ok += 1;
    rows.push({
      id: c.id,
      pass,
      categorie: c.categorie,
      reussi: failures.length === 0,
      tours: conv.turns,
      fin: conv.ending,
      echecs: failures,
      forme: form,
      juge: verdict,
      outils: conv.tools,
      conversation: conv.transcript,
    });
    console.log(
      `${failures.length ? "✗" : "✓"} ${c.id} (${conv.turns} tours, ${conv.ending}) : ${conv.tools.map((t) => `${t.nom}${t.erreur ? "!" : ""}`).join(", ") || "aucun outil"}${failures.length ? `  ⛔ ${failures.join(" ; ")}` : ""}${form.length ? `  ⚠ ${form.join(", ")}` : ""}`,
    );
    if ((await spentUsd()) - before > ceilingUsd) {
      console.log(`Plafond de ${ceilingUsd} $ atteint : arrêt.`);
      break run;
    }
  }
}

const sorted = [...secretaryLatencies].sort((a, b) => a - b);
const quantile = (q: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0;
const percent = (n: number, total: number) => `${Math.round((100 * n) / Math.max(total, 1))} %`;
await new Promise((resolve) => setTimeout(resolve, 3000));
const cost = (await spentUsd()) - before;
const total = [...byCategory.values()].reduce(
  (acc, s) => ({ ok: acc.ok + s.ok, total: acc.total + s.total }),
  { ok: 0, total: 0 },
);
console.log("");
console.log("Réussite par catégorie :");
for (const [category, s] of [...byCategory.entries()].sort()) {
  console.log(`  ${category} : ${percent(s.ok, s.total)} (${s.ok}/${s.total})`);
}
console.log(`Réussite globale : ${percent(total.ok, total.total)} (${total.ok}/${total.total}).`);
console.log(`Simulations en échec : ${crashes} ; erreurs d'outils renvoyées : ${toolErrors}.`);
console.log(`Écarts de forme (sans échec) : ${formIssues}.`);
console.log(`Appels aux modèles : ${usage.calls}.`);
console.log(
  `Temps de réponse de la secrétaire : médiane ${quantile(0.5)} ms, 95 % sous ${quantile(0.95)} ms.`,
);
console.log(`Durée totale : ${Math.round((Date.now() - startedAt) / 1000)} s.`);
console.log(`Coût réel : ${cost.toFixed(4)} $.`);
if (outputPath) {
  await Deno.writeTextFile(
    outputPath,
    JSON.stringify(
      {
        modeles: { secretaryModel, clientModel, judgeModel: withJudge ? judgeModel : null },
        cost,
        rows,
      },
      null,
      2,
    ),
  );
}
