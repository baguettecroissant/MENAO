// Évaluation du chat « Demander à MENAO » (F-160, lot E, ADR 0348 ; F-388, ADR 0557). Pose chaque
// question d'un fichier de cas au vrai modèle, sur un vrai appel d'offres de la base d'essai et
// avec les vraies bibliothèques, puis compare la réponse à ce qui est attendu : nombres, outils
// appelés, changements préparés, question de précision. Rien n'est enregistré dans le dossier.
// Les cas tirés de vrais plans restent hors du dépôt.
// Usage (clés dans .env.staging, jamais affichées) :
//   deno run -A --config ../deno.json eval/run.ts <id de l'appel d'offres> <cas.json> <rapport.json>
// Variables : ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, et
// EVAL_TOKEN (jeton d'accès de l'artisan d'essai). SEULEMENT=id,id : une partie des cas.
// Coût réel calculé sur l'usage de chaque réponse (cache compris) et les tarifs de
// _shared/eval-cost.ts. EN_PARALLELE : questions posées en même temps (4).
import { createClient } from "@supabase/supabase-js";
import type { ChatAction } from "../../../../packages/core/src/plan-chat-actions.ts";
import type { ChatAnswer } from "../../../../packages/core/src/plan-chat-tools.ts";
import { llmConfig, planChatModel } from "../../_shared/ai.ts";
import { costLine, Spending } from "../../_shared/eval-cost.ts";
import { askPlanChat, type ChatOutcome, type ChatUsage } from "../chat.ts";
import { cctpReader, findPosts, readDossier } from "../dossier.ts";
import { planImages } from "../images.ts";
import { chatLibrary, loadLibraryData } from "../library.ts";

type Case = {
  id: string;
  question: string;
  /** Tous attendus, dans le texte ou dans ce qui s'affiche dessous. */
  nombres?: number[];
  un_parmi?: number[];
  /** Mots attendus dans la réponse, sans accents. */
  mots?: string[];
  /** Mots qui ne doivent pas s'y trouver. */
  jamais?: string[];
  outils?: string[];
  /** Changements attendus, par type ; `[]` : aucun. */
  actions?: ChatAction["type"][];
  precision?: boolean;
};

const [tenderId, casesPath, reportPath] = Deno.args;
const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) {
    console.error(`Variable manquante : ${name}.`);
    Deno.exit(1);
  }
  return value;
};
if (!tenderId || !casesPath || !reportPath) {
  console.error("usage : deno run -A eval/run.ts <id appel d'offres> <cas.json> <rapport.json>");
  Deno.exit(1);
}
const options = { auth: { persistSession: false } };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), options);
const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
  ...options,
  global: { headers: { Authorization: `Bearer ${env("EVAL_TOKEN")}` } },
});
const only = Deno.env.get("SEULEMENT")?.split(",");
const cases = (JSON.parse(await Deno.readTextFile(casesPath)) as Case[]).filter(
  (c) => !only || only.includes(c.id),
);
const dossier = await readDossier(asUser, tenderId);
if (!dossier) {
  console.error("Appel d'offres introuvable avec ce jeton.");
  Deno.exit(1);
}
const { data: trades } = await admin
  .from("trades")
  .select("code, label")
  .eq("active", true)
  .order("sort_order");

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Tous les nombres de la réponse : texte, métré, fournitures, chiffrage. */
function numbersOf(answer: string, result: ChatAnswer): number[] {
  const found = [...answer.matchAll(/\d[\d\s]*(?:[,.]\d+)?/g)].map((m) =>
    Number(m[0].replace(/\s/g, "").replace(",", ".")),
  );
  const cents = (value: number | null | undefined) => {
    if (value !== null && value !== undefined) found.push(value / 100);
  };
  for (const l of result.lignes) found.push(l.quantite);
  for (const f of result.fournitures) {
    found.push(f.quantite);
    cents(f.total_centimes);
  }
  cents(result.total_centimes);
  const pricing = result.chiffrage;
  for (const l of pricing?.lignes ?? []) {
    found.push(l.quantite);
    cents(l.total_centimes);
  }
  cents(pricing?.total_centimes);
  for (const value of [pricing?.heures, pricing?.jours]) {
    if (value !== null && value !== undefined) found.push(value);
  }
  return found;
}
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005);

/** Ce qui manque à la réponse ; vide : le cas est juste. */
function faults(c: Case, outcome: ChatOutcome, tools: readonly string[]): string[] {
  if (outcome.kind === "failed") return [`échec : ${outcome.reason}`];
  if (outcome.kind === "question") return c.precision ? [] : ["précision au lieu d'une réponse"];
  if (c.precision) return ["réponse au lieu d'une précision"];
  const out: string[] = [];
  const numbers = numbersOf(outcome.answer, outcome.result);
  const has = (e: number) => numbers.some((x) => near(x, e));
  out.push(...(c.nombres ?? []).filter((e) => !has(e)).map((e) => `manque ${e}`));
  if (c.un_parmi && !c.un_parmi.some(has)) out.push(`aucun de ${c.un_parmi.join(", ")}`);
  const said = plain([outcome.answer, ...(outcome.result.a_verifier ?? [])].join("\n"));
  out.push(
    ...(c.mots ?? []).filter((w) => !said.includes(plain(w))).map((w) => `mot absent : ${w}`),
  );
  out.push(
    ...(c.jamais ?? []).filter((w) => said.includes(plain(w))).map((w) => `mot interdit : ${w}`),
  );
  out.push(...(c.outils ?? []).filter((t) => !tools.includes(t)).map((t) => `outil absent : ${t}`));
  if (c.actions) {
    const done = [...new Set((outcome.result.actions ?? []).map((a) => a.type))].sort();
    const asked = [...new Set(c.actions)].sort();
    if (done.join() !== asked.join()) out.push(`changements : ${done.join(", ") || "aucun"}`);
  }
  return out;
}

const llm = llmConfig();
if (!llm) {
  console.error("Variable manquante : ANTHROPIC_API_KEY.");
  Deno.exit(1);
}
const spending = new Spending();
spending.track(llm.client);
const model = planChatModel();

async function ask(c: Case) {
  const usage: ChatUsage = { inputTokens: 0, outputTokens: 0 };
  const tools: string[] = [];
  const started = Date.now();
  let outcome: ChatOutcome;
  try {
    outcome = await askPlanChat({
      client: llm!.client,
      model,
      dossier: {
        ...dossier!,
        posts: (text, lot) => findPosts(dossier!.rows, text, lot),
        cctp: cctpReader(dossier!),
      },
      trades: (trades ?? []).map((t) => `${t.code} : ${t.label}`).join("\n"),
      history: [],
      context: "",
      question: c.question,
      library: chatLibrary(() =>
        loadLibraryData(admin, asUser, dossier!.artisanId, dossier!.trades),
      ),
      images: planImages(admin, dossier!.files),
      usage,
      onStep: (step) => tools.push(step.outil),
    });
  } catch (error) {
    console.error(c.id, error instanceof Error ? error.message : "?");
    outcome = { kind: "failed", reason: "invalid" };
  }
  const wrong = faults(c, outcome, tools);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  console.log(`${wrong.length ? "✗" : "✓"} ${c.id} · ${seconds} s ${wrong.join(" ; ")}`);
  return {
    id: c.id,
    question: c.question,
    juste: wrong.length === 0,
    fautes: wrong,
    secondes: seconds,
    outils: tools,
    jetons: usage,
    reponse: outcome,
  };
}

const rows: Awaited<ReturnType<typeof ask>>[] = [];
const queue = [...cases];
// La première question remplit le cache des consignes et du dossier ; les autres le relisent.
const first = queue.shift();
if (first) rows.push(await ask(first));
await Promise.all(
  Array.from({ length: Number(Deno.env.get("EN_PARALLELE")) || 4 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) rows.push(await ask(c));
  }),
);
const passed = rows.filter((r) => r.juste).length;
await Deno.writeTextFile(
  reportPath,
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
console.log(`\n${passed}/${rows.length} justes · modèle ${model}`);
console.log(costLine(spending));
