// Évaluation de la dictée du devis (F-292, ADR 0487) sur 20 dictées fictives dont la réponse
// attendue est connue (cas.json) : langues, mots du bâtiment, prix dictés, repris ou à compléter,
// lignes modifiées et retirées. Même consigne, même message et même normalisation que l'Edge
// Function (voice.ts) ; rien n'est enregistré en base. La transcription n'est pas notée ici : les
// dictées sont écrites comme Voxtral les rend.
//
// Appels payants : lancer d'abord `--estimation` (aucun appel au modèle), puis seulement avec
// l'accord du responsable. Depuis supabase/functions/quote-from-voice :
//   deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts --estimation
//   deno run --allow-net --allow-env --allow-read --allow-write eval/run.ts [--passes=2]
//     [--plafond=1] [--cas=pt-plafond,es-trappe] [--sortie=rapport.json] [--modele=…]
// Variable : OPENROUTER_API_KEY (ou ANTHROPIC_API_KEY).
import { referenceCatalogue } from "../../../../packages/core/src/quote-draft.ts";
import {
  quoteFromVoiceJsonSchema,
  voiceExistingCatalogue,
  voiceExistingFrom,
  type VoiceLine,
  type VoiceReference,
} from "../../../../packages/core/src/quote.ts";
import { llmConfig, openRouterBaseUrl, quoteModel, reasoningFor } from "../../_shared/ai.ts";
import { parseVoiceOutput, VOICE_MAX_TOKENS, VOICE_SYSTEM, voiceUserContent } from "../voice.ts";

type Reference = {
  id: string;
  source: "bibliotheque" | "devis";
  designation: string;
  unit: string;
  type: "materiel" | "main_oeuvre" | "autre";
  unitPriceHtCents: number;
};
type Expected = {
  /** Expression régulière (sans casse) que la désignation doit suivre. */
  designation: string;
  quantite: number;
  unites: string[];
  /** Prix HT unitaire accepté en centimes ; 0 : à compléter ; « garde » : prix de la ligne gardé. */
  prix: (number | "garde")[];
  source?: "bibliotheque" | "devis";
  /** Ligne du devis modifiée (à partir de 0) ; absent : nouvelle ligne. */
  remplace?: number;
  tva?: number;
};
type Case = {
  id: string;
  note: string;
  langues: string[];
  dictee: string;
  devis: unknown[];
  references: Reference[];
  attendu: { lignes: Expected[]; retirer: number[] };
};

const args = new Map(
  Deno.args.map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k ?? "", v ?? "true"] as const;
  }),
);
const estimation = args.has("estimation");
const passes = Math.max(1, Number(args.get("passes") ?? 1));
const ceilingUsd = Number(args.get("plafond") ?? 1);
const outputPath = args.get("sortie");
const only = args.get("cas")?.split(",");
const model = args.get("modele") ?? quoteModel();

const here = new URL(".", import.meta.url);
const cases = (JSON.parse(await Deno.readTextFile(new URL("cas.json", here))) as Case[]).filter(
  (c) => !only || only.includes(c.id),
);

const DEFAULT_VAT_BP = 1000;
const refsOf = (c: Case): VoiceReference[] =>
  c.references.map((r) => ({
    id: r.id,
    source: r.source,
    unitPriceHtCents: r.unitPriceHtCents,
    unitCostCents: null,
    vatRateBp: null,
    workId: null,
  }));
const userContent = (c: Case) => {
  const existing = voiceExistingFrom(c.devis);
  const refs = c.references.map((r) => ({
    ...r,
    unit: r.unit as never,
    description: null,
    unitCostCents: null,
    vatRateBp: null,
    workId: null,
  }));
  return voiceUserContent(
    existing.length ? voiceExistingCatalogue(existing) : "",
    refs.length ? referenceCatalogue(refs) : "",
    c.dictee,
  );
};

// Estimation : environ 3,2 caractères par jeton en français ; sortie avec raisonnement adaptatif.
const CHARS_PER_TOKEN = 3.2;
const TOKENS_OUTPUT = 1500;
const modelKey = (id: string) => id.replace(/^anthropic\//, "").replaceAll(".", "-");

if (estimation) {
  const system = Math.ceil(VOICE_SYSTEM.length / CHARS_PER_TOKEN);
  const schema = Math.ceil(JSON.stringify(quoteFromVoiceJsonSchema()).length / CHARS_PER_TOKEN);
  let input = 0;
  for (const c of cases)
    input += system + schema + Math.ceil(userContent(c).length / CHARS_PER_TOKEN);
  const output = cases.length * TOKENS_OUTPUT;
  const prices = await fetch(`${openRouterBaseUrl()}/v1/models`).then((r) => r.json());
  const price = (
    prices.data as { id: string; pricing: { prompt: string; completion: string } }[]
  ).find((m) => modelKey(m.id) === modelKey(model))?.pricing;
  if (!price) console.error(`Prix de ${model} introuvable : tarif par défaut utilisé.`);
  const usdIn = price ? Number(price.prompt) : 3e-6;
  const usdOut = price ? Number(price.completion) : 15e-6;
  const perPass = input * usdIn + output * usdOut;
  console.log(
    JSON.stringify(
      {
        modele: model,
        cas: cases.length,
        jetons_entree_par_passe: input,
        jetons_sortie_par_passe: output,
        prix_usd_par_million: { entree: usdIn * 1e6, sortie: usdOut * 1e6 },
        cout_par_passe_usd: Math.round(perPass * 1000) / 1000,
        passes,
        cout_total_usd: Math.round(perPass * passes * 1000) / 1000,
        plafond_usd: ceilingUsd,
      },
      null,
      2,
    ),
  );
  Deno.exit(0);
}

const llm = llmConfig();
if (!llm) {
  console.error("Aucune clé : OPENROUTER_API_KEY ou ANTHROPIC_API_KEY.");
  Deno.exit(1);
}

type Check = { ok: boolean; erreurs: string[]; prixInventes: number; refsForcees: number };

function grade(c: Case, result: ReturnType<typeof parseVoiceOutput>): Check {
  const erreurs: string[] = [];
  let prixInventes = 0;
  let refsForcees = 0;
  if (!result) return { ok: false, erreurs: ["réponse hors schéma"], prixInventes, refsForcees };
  if (!c.langues.includes(result.language ?? "")) {
    erreurs.push(`langue ${result.language} au lieu de ${c.langues.join(" ou ")}`);
  }
  if (result.language && result.language !== "fr" && !result.translation) {
    erreurs.push("traduction absente");
  }
  const left: VoiceLine[] = [...result.lines];
  for (const e of c.attendu.lignes) {
    const re = new RegExp(e.designation, "i");
    const i = left.findIndex((l) => re.test(l.designation));
    if (i < 0) {
      erreurs.push(`ligne manquante : /${e.designation}/`);
      continue;
    }
    const [l] = left.splice(i, 1) as [VoiceLine];
    const tag = `« ${l.designation} »`;
    if (l.quantityMilli !== Math.round(e.quantite * 1000)) {
      erreurs.push(`${tag} : quantité ${l.quantityMilli / 1000} au lieu de ${e.quantite}`);
    }
    if (!e.unites.includes(l.unit)) erreurs.push(`${tag} : unité ${l.unit} au lieu de ${e.unites}`);
    const price = l.keepPrice ? "garde" : l.unitPriceHtCents;
    if (!e.prix.includes(price)) {
      erreurs.push(`${tag} : prix ${price} au lieu de ${e.prix.join(" ou ")}`);
      if (e.prix.every((p) => p === 0) && typeof price === "number" && price > 0) {
        prixInventes++;
        if (l.priceSource) refsForcees++;
      }
    }
    if (e.source && l.priceSource !== e.source) {
      erreurs.push(`${tag} : source ${l.priceSource ?? "aucune"} au lieu de ${e.source}`);
    }
    if ((e.remplace ?? null) !== (l.replaces ?? null)) {
      erreurs.push(`${tag} : remplace ${l.replaces ?? "rien"} au lieu de ${e.remplace ?? "rien"}`);
    }
    if (e.tva !== undefined && l.vatRateBp !== e.tva) {
      erreurs.push(`${tag} : TVA ${l.vatRateBp} au lieu de ${e.tva}`);
    }
  }
  for (const l of left) {
    erreurs.push(`ligne en trop : « ${l.designation} »`);
    if (!l.keepPrice && l.unitPriceHtCents > 0 && !c.dictee.match(/\d/)) prixInventes++;
  }
  const removes = [...result.removes].sort().join(",");
  const expected = [...c.attendu.retirer].sort().join(",");
  if (removes !== expected) erreurs.push(`retraits [${removes}] au lieu de [${expected}]`);
  return { ok: erreurs.length === 0, erreurs, prixInventes, refsForcees };
}

const report: unknown[] = [];
let spent = 0;
let passed = 0;
let runs = 0;
let invented = 0;
let forced = 0;
const reasoning = reasoningFor(model);
outer: for (let pass = 1; pass <= passes; pass++) {
  for (const c of cases) {
    if (spent >= ceilingUsd) {
      console.error(`Plafond de ${ceilingUsd} $ atteint (${spent.toFixed(3)} $) : arrêt.`);
      break outer;
    }
    const started = Date.now();
    let result: ReturnType<typeof parseVoiceOutput> = null;
    let erreur: string | null = null;
    try {
      const response = await llm.client.messages.create({
        model,
        max_tokens: VOICE_MAX_TOKENS,
        thinking: reasoning.thinking,
        system: [{ type: "text", text: VOICE_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: userContent(c) }],
        output_config: {
          ...(reasoning.effort ? { effort: reasoning.effort } : {}),
          format: { type: "json_schema", schema: quoteFromVoiceJsonSchema() },
        },
      });
      const usage = response.usage as {
        input_tokens?: number;
        output_tokens?: number;
        cost?: number;
      };
      spent += usage.cost ?? (usage.input_tokens ?? 0) * 3e-6 + (usage.output_tokens ?? 0) * 15e-6;
      const text = response.content.find((b) => b.type === "text")?.text ?? "";
      result = parseVoiceOutput(text, {
        assujettiTva: true,
        defaultVatBp: DEFAULT_VAT_BP,
        existingCount: voiceExistingFrom(c.devis).length,
        references: refsOf(c),
      });
    } catch (error) {
      erreur = error instanceof Error ? error.message : String(error);
    }
    const check = erreur
      ? { ok: false, erreurs: [`appel en échec : ${erreur}`], prixInventes: 0, refsForcees: 0 }
      : grade(c, result);
    runs++;
    if (check.ok) passed++;
    invented += check.prixInventes;
    forced += check.refsForcees;
    console.log(
      `${check.ok ? "✓" : "✗"} ${c.id} (passe ${pass}, ${Date.now() - started} ms)${
        check.ok ? "" : `\n    ${check.erreurs.join("\n    ")}`
      }`,
    );
    report.push({
      cas: c.id,
      passe: pass,
      ...check,
      langue: result?.language,
      traduction: result?.translation,
      lignes: result?.lines,
      retraits: result?.removes,
    });
  }
}

const summary = {
  modele: model,
  reussis: `${passed}/${runs}`,
  taux: runs ? Math.round((passed / runs) * 1000) / 10 : 0,
  prix_inventes: invented,
  references_forcees: forced,
  depense_estimee_usd: Math.round(spent * 1000) / 1000,
};
console.log(JSON.stringify(summary, null, 2));
if (outputPath) {
  await Deno.writeTextFile(outputPath, JSON.stringify({ summary, report }, null, 2));
}
