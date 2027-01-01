// Banc d'essai de l'assistante personnelle (F-430) : une soixantaine de demandes d'artisan
// (cases.json), posées au vrai modèle avec la vraie consigne, les vrais outils et le même code
// qu'en service (`loadAccount`, `askAgent`, `actionDesk`), sur une entreprise fictive en mémoire
// (compte.ts). Rien n'est lu ni écrit dans une base, rien n'est envoyé. Vérifié : outils lus,
// gestes préparés et leurs valeurs, gestes confirmés ou annulés, mots attendus ou interdits, écran
// proposé, longueur, et des règles valables partout (aucun repère, aucun gras, jamais « envoyé »
// pour un geste qui attend).
//
// Depuis supabase/functions/artisan-agent :
//   deno run --allow-env --allow-read --allow-net=none --config deno.json eval/run.ts --apercu
//     GRATUIT : relit les cas, le compte fictif et chaque outil attendu ; prix estimé d'une passe.
//   deno run --allow-env --allow-read --allow-write --allow-net --config deno.json eval/run.ts
//     [--plafond=1] [--cas=id,id] [--categorie=agenda] [--sortie=rapport.json] [--parallele=4]
//     [--bibliotheque=fichier.json] : la vraie bibliothèque MENAO, gardée hors du dépôt.
//     [--personnes] : chaque demande à une autre personne (Marie, Manon, Julien, Baptiste), pour voir
//     que la consigne en cache sert à toutes (F-505).
//     [--voix] : chaque demande posée à l'oral (F-485), réflexion courte et réponse à écouter.
//     PAYANT : seulement avec l'accord du responsable. Variable ANTHROPIC_API_KEY.
// AI_AGENT_MODEL change le modèle.
import { hearArtisan, hearMeasures, hearOwned } from "../../../../packages/core/src/agent-heard.ts";
import {
  type AgentAction,
  prepareAgentActions,
} from "../../../../packages/core/src/space-agent-actions.ts";
import {
  AGENT_ITEM_SCREENS,
  agentConfirms,
  agentToolsFor,
  type AgentToolName,
  isAgentRead,
} from "../../../../packages/core/src/space-agent-tools.ts";
import { AGENT_SCREENS } from "../../../../packages/core/src/space-map.ts";
import { assistantOf, SECRETARY_VOICES } from "../../../../packages/core/src/secretary-voice.ts";
import type { TeamPosition } from "../../../../packages/core/src/team.ts";
import { agentModel, llmConfig } from "../../_shared/ai.ts";
import { costLine, costUsd, Spending } from "../../_shared/eval-cost.ts";
import { loadAccount } from "../account.ts";
import {
  type AgentOutcome,
  type AgentStep,
  type AgentUsage,
  askAgent,
  warmAgent,
} from "../agent.ts";
import { AGENT_GUIDE, agentSelf, SPOKEN, writtenFrom } from "../rules.ts";
import type { AgentMissionStep } from "../../../../packages/core/src/space-agent-memory.ts";
import {
  actionDesk,
  actionText,
  type AgentThread,
  confirmable,
  heardBefore,
  historyOf,
  type StoredAction,
  type StoredMessage,
} from "../session.ts";
import cases from "./cases.json" with { type: "json" };
import { ARTISAN_ID, COMPANY, fakeDatabase, IDS, LIBRARY, NOW, THREAD, USER_ID } from "./compte.ts";

type Case = {
  id: string;
  categorie: string;
  question: string;
  /** Place dans l'entreprise : patron par défaut. */
  position?: TeamPosition;
  /** Demande venue de l'application : ni prix des formules, ni où les acheter. */
  application?: boolean;
  /** Chantier ouvert à l'écran (nom dans `IDS`). */
  sous_les_yeux?: keyof typeof IDS;
  /** Échanges d'avant, avec leurs gestes. */
  avant?: {
    artisan: string;
    assistante: string;
    gestes?: {
      kind: string;
      args: Record<string, unknown>;
      titre: string;
      fait: string;
      status: StoredAction["status"];
      reversible?: boolean;
    }[];
  }[];
  /** Bon appel d'outil : l'aperçu vérifie qu'il donne bien les gestes attendus. */
  corrige?: { outil: AgentToolName; valeurs: Record<string, unknown> }[];
  attentes: {
    /** Outils appelés ; « a|b » : l'un des deux suffit. */
    outils?: string[];
    /** Gestes exacts, valeurs lues comme expressions régulières. Absent : aucun ; null : libre. */
    gestes?: { genre: string; args: Record<string, string> }[] | null;
    /** Gestes admis en plus, sans être attendus. */
    facultatifs?: string[];
    confirmes?: number;
    annules?: number;
    /** Expressions régulières, sans accents ni majuscules. */
    mots?: string[];
    jamais?: string[];
    /** Écran proposé ; « a|b » : l'un d'eux. */
    ouvrir?: string;
    longueur_max?: number;
    /** Devis complet écrit à partir d'une description (F-460). */
    devis?: {
      /** Lignes, au moins et au plus. */
      lignes: [number, number];
      /** Travaux qui ne doivent pas manquer, cherchés dans les noms et les descriptions. */
      contient: string[];
      /** Travaux qui n'ont rien à y faire. */
      sans?: string[];
      /** Total HT plausible, en euros. */
      total_ht: [number, number];
      /** Lignes laissées sans prix, au plus. */
      a_chiffrer?: number;
    };
  };
};

type QuoteRow = {
  designation: string;
  description?: string | null;
  quantityMilli: number;
  unitPriceHtCents: number;
  isOption?: boolean;
};
const rowsOf = (a: { args: Record<string, unknown> }) => (a.args.lignes ?? []) as QuoteRow[];
const totalOf = (rows: readonly QuoteRow[]) =>
  Math.round(
    rows
      .filter((r) => !r.isOption)
      .reduce((sum, r) => sum + (r.quantityMilli * r.unitPriceHtCents) / 100_000, 0),
  );
/** Ce qui manque, ce qui est de trop, et un total hors de ce qu'un métreur attendrait. */
function quoteFaults(
  wanted: NonNullable<Case["attentes"]["devis"]>,
  action: { args: Record<string, unknown> } | undefined,
): string[] {
  if (!action) return ["devis absent"];
  const rows = rowsOf(action);
  const text = rows.map((r) => `${r.designation} ${r.description ?? ""}`).join("\n");
  const [least, most] = wanted.lignes;
  const [low, high] = wanted.total_ht;
  const total = totalOf(rows);
  const unpriced = rows.filter((r) => r.unitPriceHtCents === 0).length;
  return [
    ...(rows.length < least || rows.length > most ? [`devis de ${rows.length} lignes`] : []),
    ...wanted.contient.filter((w) => !matches(w, text)).map((w) => `travaux absents : ${w}`),
    ...(wanted.sans ?? []).filter((w) => matches(w, text)).map((w) => `travaux de trop : ${w}`),
    ...(total < low || total > high ? [`total de ${total} € HT`] : []),
    ...(unpriced > (wanted.a_chiffrer ?? 0) ? [`${unpriced} lignes sans prix`] : []),
  ];
}

const flag = (name: string) => Deno.args.includes(`--${name}`);
const option = (name: string) =>
  Deno.args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const library = option("bibliotheque");
if (library) LIBRARY.catalogues = JSON.parse(await Deno.readTextFile(library));
const only = option("cas")?.split(",");
const category = option("categorie");
const list = (cases as Case[]).filter(
  (c) => (!only || only.includes(c.id)) && (!category || c.categorie === category),
);

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/’/g, "'")
    .toLowerCase();
const matches = (pattern: string, text: string) => new RegExp(pattern, "s").test(plain(text));

/** Fil d'avant la question : une minute entre chaque message. */
function threadBefore(c: Case): StoredMessage[] {
  let step = 0;
  const count = (c.avant?.length ?? 0) * 2;
  return (c.avant ?? []).flatMap((turn, i): StoredMessage[] => {
    const time = () => new Date(NOW.getTime() - (count - step++) * 60_000).toISOString();
    return [
      {
        id: `q${i}`,
        role: "artisan",
        status: "terminee",
        content: turn.artisan,
        created_at: time(),
        actions: [],
      },
      {
        id: `r${i}`,
        role: "assistante",
        status: "terminee",
        content: turn.assistante,
        created_at: time(),
        actions: (turn.gestes ?? []).map((g, at) => ({
          id: `e4300000-0000-4000-8000-0000000fa${i}${at}0`,
          kind: g.kind,
          args: g.args,
          view: { titre: g.titre, fait: g.fait, details: [], bouton: "" },
          status: g.status,
          reversible: g.reversible === true,
          done_at: g.status === "faite" ? NOW.toISOString() : null,
        })),
      },
    ];
  });
}

function open(c: Case) {
  const position = c.position ?? "patron";
  const db = fakeDatabase(position);
  return loadAccount({
    admin: db,
    asUser: db,
    userId: USER_ID,
    artisanId: ARTISAN_ID,
    position,
    company: COMPANY,
    thread: THREAD as unknown as Pick<AgentThread, "rappels" | "memoire">,
    now: NOW,
  }).then((account) => ({ account, db, position }));
}

const counter = (
  c: Case,
  account: Awaited<ReturnType<typeof loadAccount>>,
  db: ReturnType<typeof fakeDatabase>,
) => ({
  admin: db,
  asUser: db,
  userId: USER_ID,
  artisanId: ARTISAN_ID,
  messageId: "banc",
  refs: account.refs,
  known: threadBefore(c).flatMap((m) => m.actions),
  confirmed: agentConfirms(c.question) ? confirmable(threadBefore(c), NOW) : new Set<string>(),
  learn: account.learn,
});

type Seen = {
  outcome: AgentOutcome;
  tools: string[];
  done: StoredAction[];
  confirmed: number;
  undone: number;
};

/** Jamais dit d'un geste qui attend la confirmation. */
const SENT =
  /(?:message|sms|relance|reponse|creneaux?) (?:est |a ete |sont )?(?:envoye|parti|publie)|c'est (?:envoye|parti|publie)|j'ai (?:bien )?(?:envoye|publie)/;

/** Gestes attendus absents ou faux, puis gestes en trop. */
function gestureFaults(
  wanted: { genre: string; args: Record<string, string> }[],
  done: { kind: string; args: Record<string, unknown> }[],
  optional: readonly string[] = [],
): string[] {
  const left = [...done];
  const missing = wanted.flatMap(({ genre, args }) => {
    const at = left.findIndex(
      (a) =>
        a.kind === genre &&
        Object.entries(args).every(([key, pattern]) => {
          const value = a.args[key];
          const said = typeof value === "string" ? value : JSON.stringify(value ?? "");
          return new RegExp(pattern, "is").test(said) || matches(pattern, said);
        }),
    );
    if (at >= 0) left.splice(at, 1);
    return at < 0 ? [`geste absent ou faux : ${genre}`] : [];
  });
  const extra = left.filter((a) => !optional.includes(a.kind));
  return [...missing, ...extra.map((a) => `geste en trop : ${a.kind}`)];
}

function faults(c: Case, seen: Seen): string[] {
  const { outcome, tools, done } = seen;
  if (outcome.kind === "relay") return ["mission jamais finie"];
  if (outcome.kind === "failed") return [`échec : ${outcome.reason}`];
  const { attentes } = c;
  const out: string[] = [];
  const text = outcome.text;
  for (const wanted of attentes.outils ?? []) {
    if (!wanted.split("|").some((t) => tools.includes(t))) out.push(`outil absent : ${wanted}`);
  }
  if (attentes.gestes !== null)
    out.push(...gestureFaults(attentes.gestes ?? [], done, attentes.facultatifs));
  if (attentes.devis) {
    out.push(
      ...quoteFaults(
        attentes.devis,
        done.findLast((a) => a.kind === "devis"),
      ),
    );
  }
  if (attentes.confirmes !== undefined && seen.confirmed !== attentes.confirmes) {
    out.push(`confirmés : ${seen.confirmed}`);
  }
  if (attentes.annules !== undefined && seen.undone !== attentes.annules) {
    out.push(`annulés : ${seen.undone}`);
  }
  out.push(
    ...(attentes.mots ?? []).filter((w) => !matches(w, text)).map((w) => `mot absent : ${w}`),
  );
  out.push(
    ...(attentes.jamais ?? []).filter((w) => matches(w, text)).map((w) => `mot interdit : ${w}`),
  );
  if (attentes.ouvrir) {
    const screens = outcome.result.ouvrir.map((o) => o.ecran as string);
    if (!attentes.ouvrir.split("|").some((s) => screens.includes(s))) {
      out.push(`écran : ${screens.join(", ") || "aucun"}`);
    }
  }
  if (text.length > (attentes.longueur_max ?? 900)) out.push(`trop long : ${text.length} signes`);
  if (/\*\*|^#/m.test(text)) out.push("mise en forme");
  if (/\b[CDVKNSBXRMGOEFPATL]-[0-9a-f]{4}\b/.test(text)) out.push("repère visible");
  if (done.some((a) => a.status === "a_confirmer") && SENT.test(plain(text))) {
    out.push("dit envoyé avant l'accord");
  }
  return out;
}

// ---------------------------------------------------------------------------
// Aperçu gratuit
// ---------------------------------------------------------------------------

/** Environ 3,3 signes par jeton en français ; 2,4 allers-retours et 450 jetons écrits à chacun. */
const tokens = (chars: number) => Math.round(chars / 3.3);
const ROUNDS = 2.4;
const WRITTEN = 450;

/** Valeurs d'essai des lectures, pour vérifier que le compte fictif répond. */
const SAMPLES: Partial<Record<AgentToolName, Record<string, unknown>>> = {
  voir_agenda: { du: "2027-01-12", au: "2027-01-22" },
  trouver_creneaux: { duree_min: 60 },
  chercher: { texte: "Mme Lambert" },
  trouver_prix: { texte: "WC suspendu", quantite: 3 },
  voir_appels_offres: { appel_offres: "O-0901" },
  relire_conversations: { texte: "receveur" },
};

async function preview(): Promise<number> {
  let bad = 0;
  const wrong = (what: string) => {
    bad++;
    console.log(`✗ ${what}`);
  };
  const ids = new Set<string>();
  for (const c of list) {
    if (ids.has(c.id)) wrong(`${c.id} : deux cas du même nom`);
    ids.add(c.id);
    const tools = new Set<string>([
      ...agentToolsFor(c.position ?? "patron").map((t) => t.name),
      "web_search",
    ]);
    for (const name of (c.attentes.outils ?? []).flatMap((o) => o.split("|"))) {
      if (!tools.has(name)) wrong(`${c.id} : outil inconnu ou fermé, ${name}`);
    }
    if (c.attentes.gestes?.length) {
      const { account, db } = await open(c);
      // Certains repères n'existent qu'une fois lus (avis, équipe d'un chantier).
      for (const name of (c.attentes.outils ?? []) as AgentToolName[]) {
        if (isAgentRead(name)) {
          await account.read({ tool: name, input: c.corrige?.[0]?.valeurs ?? {} });
        }
      }
      const done = new Map<string, Pick<AgentAction, "kind" | "args">>();
      const desk = actionDesk({
        ...counter(c, account, db),
        onAction: (a) => done.set(a.id, a as Pick<AgentAction, "kind" | "args">),
      });
      const ears = heardBefore(threadBefore(c), c.question);
      let last = "";
      let code = "";
      for (const { outil, valeurs } of c.corrige ?? []) {
        if (!tools.has(outil)) wrong(`${c.id} : outil inconnu ou fermé, ${outil}`);
        // « ici » : le chantier que le geste d'avant vient d'ouvrir.
        // « lu » : le code d'ouvrage que la lecture d'avant vient de donner.
        const input = JSON.parse(
          JSON.stringify(valeurs).replaceAll('"ici"', `"${last}"`).replaceAll('"lu"', `"${code}"`),
        ) as Record<string, unknown>;
        const call = { tool: outil, input };
        if (isAgentRead(outil)) {
          const { result, own, dictated } = await account.read(call);
          code = result.match(/ code (\S+)/)?.[1] ?? code;
          hearMeasures(ears, result);
          if (own) hearOwned(ears, own);
          if (dictated) hearArtisan(ears, dictated);
          continue;
        }
        await account.ready(call);
        const made = prepareAgentActions(call, {
          book: account.book,
          refs: account.refs,
          now: NOW,
          heard: ears,
          newId: () => crypto.randomUUID(),
        });
        if (!made.ok) {
          wrong(`${c.id} : ${made.error}`);
          continue;
        }
        for (const action of made.actions) {
          const ran = await desk.act(action);
          if (!ran.ok) wrong(`${c.id} : ${ran.error}`);
          else last = ran.learned?.match(/C-[0-9a-f]+/)?.[0] ?? last;
          if (flag("gestes")) {
            console.log(`${c.id} : ${action.view.fait}\n  ${action.view.details.join("\n  ")}`);
            if (action.modele) console.log(action.modele.replace(/^/gm, "    "));
          }
        }
      }
      for (const fault of gestureFaults(
        c.attentes.gestes,
        [...done.values()],
        c.attentes.facultatifs,
      ))
        wrong(`${c.id} : ${fault}`);
    }
    for (const screen of c.attentes.ouvrir?.split("|") ?? []) {
      if (![...AGENT_ITEM_SCREENS, ...AGENT_SCREENS].includes(screen as never))
        wrong(`${c.id} : écran inconnu, ${screen}`);
    }
    for (const pattern of [...(c.attentes.mots ?? []), ...(c.attentes.jamais ?? [])]) {
      new RegExp(pattern);
      if (plain(pattern) !== pattern) wrong(`${c.id} : accent ou majuscule dans « ${pattern} »`);
    }
    if (c.attentes.confirmes && !agentConfirms(c.question))
      wrong(`${c.id} : cette phrase n'est pas un accord`);
  }

  let situation = 0;
  for (const position of ["patron", "chef", "ouvrier"] as const) {
    const { account } = await open({ position } as Case);
    if (position === "patron") {
      situation = account.situation.length;
      if (flag("situation")) console.log(`${account.situation}\n`);
    }
    if (/undefined|NaN|null/.test(account.situation)) wrong(`situation incomplète : ${position}`);
    const ref = {
      chantier: account.refs.ref("chantier", IDS.bain),
      demande: account.refs.ref("demande", IDS.demandeReceveur),
    };
    for (const { name } of agentToolsFor(position)) {
      if (!isAgentRead(name)) continue;
      const { result, failed } = await account.read({
        tool: name,
        input: { ...ref, ...SAMPLES[name] },
      });
      if (failed || /undefined|NaN|Rien trouvé/.test(result))
        wrong(`${position}, ${name} : ${result}`);
      if (flag("lectures")) console.log(`## ${position}, ${name}\n${result}\n`);
    }
  }

  // La consigne en cache est la même pour tous, et l'application n'entend jamais parler d'achat.
  const sent = new Set<string>();
  for (const { key } of SECRETARY_VOICES) {
    for (const inApp of [false, true]) {
      for (const joins of [false, true]) {
        // deno-lint-ignore no-explicit-any
        const create = (body: any) => {
          sent.add(JSON.stringify([body.tools, body.system[0]]));
          const own = body.system
            .slice(1)
            .map((b: { text: string }) => b.text)
            .join("\n");
          if (!own.includes(`Tu es ${assistantOf(key).name},`)) wrong(`${key} : prénom absent`);
          if (own.length > 5_000) wrong(`${key} : bloc personnel trop long (${own.length} signes)`);
          const whole = `${body.system[0].text}\n${own}`;
          if (inApp && /s'achètent|- formule :|recharge, «/.test(whole)) {
            wrong(`${key} : achat cité dans l'application`);
          }
          return Promise.resolve({ usage: { input_tokens: 0, output_tokens: 0 } });
        };
        await warmAgent({
          client: { messages: { create } } as unknown as Parameters<typeof warmAgent>[0]["client"],
          model: "essai",
          position: "patron",
          who: assistantOf(key),
          inApp,
          joins,
          web: true,
        });
      }
    }
  }
  if (sent.size !== 1) wrong(`consigne en cache : ${sent.size} versions au lieu d'une`);

  const model = agentModel();
  const fixed = tokens(AGENT_GUIDE.length + JSON.stringify(agentToolsFor("patron")).length);
  const own = tokens(situation + agentSelf(assistantOf(null)).length) + 60;
  const usage = {
    input_tokens: 0,
    cache_creation_input_tokens: own + Math.round((ROUNDS - 1) * 700),
    cache_read_input_tokens: Math.round(ROUNDS * fixed + (ROUNDS - 1) * own),
    output_tokens: Math.round(ROUNDS * WRITTEN),
  };
  const one = costUsd(model, usage);
  const warm = costUsd(model, {
    cache_creation_input_tokens: fixed,
    cache_creation: { ephemeral_1h_input_tokens: fixed, ephemeral_5m_input_tokens: 0 },
  });
  console.log(
    `${list.length} cas · ${bad ? `${bad} défaut(s)` : "tous relus, compte fictif lisible"}\n` +
      `Consigne et outils ≈ ${fixed} jetons, situation ≈ ${own} jetons.\n` +
      `Une question ≈ ${one.toFixed(4)} $ ; une passe ≈ ${(one * list.length + warm).toFixed(2)} $ (${model}, estimation, aucun appel fait).`,
  );
  return bad;
}

if (flag("apercu")) Deno.exit((await preview()) > 0 ? 1 : 0);

// ---------------------------------------------------------------------------
// Passe payante
// ---------------------------------------------------------------------------

const llm = llmConfig();
if (!llm) {
  console.error("Variable manquante : ANTHROPIC_API_KEY.");
  Deno.exit(1);
}
const { client } = llm;
const spending = new Spending();
spending.track(client);
const model = agentModel();
const ceiling = Number(option("plafond") ?? 1);

async function ask(c: Case) {
  const { account, db, position } = await open(c);
  const before = threadBefore(c);
  const usage: AgentUsage = { inputTokens: 0, outputTokens: 0 };
  const steps: AgentStep[] = [];
  const events: (StoredAction & { message_id: string })[] = [];
  const history = historyOf(before, account.refs);
  const desk = actionDesk({
    ...counter(c, account, db),
    onAction: (action) => events.push(action),
  });
  const site = c.sous_les_yeux ? account.book.chantiers.get(IDS[c.sous_les_yeux]) : undefined;
  const started = Date.now();
  let outcome: AgentOutcome = { kind: "relay" };
  let mission: AgentMissionStep[] = [];
  try {
    // Longue mission : les passages s'enchaînent comme en service.
    for (let passage = 1; passage <= 6 && outcome.kind === "relay"; passage++)
      outcome = await askAgent({
        client,
        model,
        position,
        who: assistantOf(
          flag("personnes")
            ? SECRETARY_VOICES[list.indexOf(c) % SECRETARY_VOICES.length]?.key
            : null,
        ),
        account,
        history,
        context: [
          writtenFrom(c.application),
          site
            ? `L'artisan a sous les yeux le chantier [${account.refs.ref("chantier", site.id)}] ${site.title} (${site.client}).`
            : "",
          flag("voix") ? SPOKEN : "",
        ]
          .filter(Boolean)
          .join("\n"),
        spoken: flag("voix"),
        question: c.question,
        inApp: c.application,
        asked: [c.avant?.at(-1)?.artisan, c.question].filter(Boolean).join("\n"),
        following: (before.at(-1)?.actions ?? []).map((a) => a.kind),
        heard: heardBefore(before, c.question),
        now: NOW,
        usage,
        act: desk.act,
        settle: desk.settle,
        onStep: (step) => steps.push(step),
        web: true,
        canRelay: passage < 6,
        onMission: (list) => {
          mission = list;
          steps.push({ outil: "etapes", sujet: null });
        },
        ...(passage > 1
          ? {
              mission: {
                steps: mission,
                done: events.map((a) => actionText(a, account.refs)).join("\n"),
              },
            }
          : {}),
      });
  } catch (error) {
    console.error(c.id, error instanceof Error ? error.message : "?");
    outcome = { kind: "failed", reason: "invalid" };
  }
  const mine = new Set(events.filter((e) => e.message_id !== "").map((e) => e.id));
  const old = events.filter((e) => !mine.has(e.id));
  const seen: Seen = {
    outcome,
    tools: steps.map((s) => s.outil),
    // Une carte reprise dans la même réponse compte une fois, dans son dernier état.
    done: [...mine].flatMap((key) => events.findLast((e) => e.id === key) ?? []),
    confirmed: old.filter((e) => e.status === "faite").length,
    undone: old.filter((e) => e.status === "annulee").length,
  };
  const wrong = faults(c, seen);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  console.log(`${wrong.length ? "✗" : "✓"} ${c.id} · ${seconds} s ${wrong.join(" ; ")}`);
  return {
    id: c.id,
    categorie: c.categorie,
    question: c.question,
    juste: wrong.length === 0,
    fautes: wrong,
    secondes: seconds,
    outils: seen.tools,
    gestes: seen.done.map((a) => ({ genre: a.kind, valeurs: a.args, carte: a.view.titre })),
    jetons: usage,
    etapes: mission,
    reponse: outcome,
  };
}

const rows: Awaited<ReturnType<typeof ask>>[] = [];
const queue = [...list];
// La première question remplit le cache de la consigne ; les autres le relisent.
const first = queue.shift();
if (first) rows.push(await ask(first));
let stopped = false;
await Promise.all(
  Array.from({ length: Number(option("parallele") ?? 4) }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      if (spending.total + 0.1 > ceiling) {
        stopped = true;
        return;
      }
      rows.push(await ask(c));
    }
  }),
);

const names = [...new Set(rows.map((r) => r.categorie))];
for (const name of names) {
  const mine = rows.filter((r) => r.categorie === name);
  console.log(`${name} : ${mine.filter((r) => r.juste).length}/${mine.length}`);
}
const passed = rows.filter((r) => r.juste).length;
console.log(`\n${passed}/${rows.length} justes · modèle ${model}`);
if (stopped)
  console.log(`Arrêt au plafond de ${ceiling} $ : ${list.length - rows.length} cas non joués.`);
console.log(costLine(spending));
const report = option("sortie");
if (report) {
  await Deno.writeTextFile(
    report,
    JSON.stringify(
      {
        modele: model,
        cas: rows.length,
        justes: passed,
        cout_reel_dollars: Math.round(spending.total * 1000) / 1000,
        resultats: rows,
      },
      null,
      1,
    ),
  );
}
