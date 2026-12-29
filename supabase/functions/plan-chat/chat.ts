// Boucle du chat « Demander à MENAO » (F-160, ADR 0346 ; F-388, ADR 0557) : le modèle comprend la
// demande et choisit les outils ; packages/core mesure, chiffre et prépare les changements ; la
// réponse cite les étapes. Un chiffre qui ne vient de nulle part renvoie la réponse au modèle.
import type Anthropic from "@anthropic-ai/sdk";
import type { CctpFound } from "../../../packages/core/src/cctp-chat.ts";
import type { DpgfUnit } from "../../../packages/core/src/dpgf.ts";
import {
  ceilingTakeoff,
  packsTakeoff,
  paintTakeoff,
  partitionTakeoff,
  priceSupplies,
  roofTakeoff,
  skirtingTakeoff,
  tileTakeoff,
  volumeTakeoff,
} from "../../../packages/core/src/materials.ts";
import {
  type ActionLine,
  type ActionRoom,
  type ChatAction,
  describeChatAction,
  mergeChatActions,
  resolveChatActions,
} from "../../../packages/core/src/plan-chat-actions.ts";
import { evaluateExpression } from "../../../packages/core/src/plan-chat-calc.ts";
import { numbersIn, unsourcedFigures } from "../../../packages/core/src/plan-chat-check.ts";
import { type ChatPricing, priceChatWorks } from "../../../packages/core/src/plan-chat-price.ts";
import { type MeasuredRoom, measureRooms } from "../../../packages/core/src/plan-chat-rooms.ts";
import {
  CHAT_TOOLS,
  type ChatAnswer,
  type ChatCall,
  ceilingForModel,
  chatAnswerFromTool,
  packsForModel,
  paintForModel,
  parseChatCall,
  partitionForModel,
  priceForModel,
  roofForModel,
  tileForModel,
  volumeForModel,
} from "../../../packages/core/src/plan-chat-tools.ts";
import type { PlanImages } from "./images.ts";
import type { ChatLibrary } from "./library.ts";
import { CHAT_RULES } from "./rules.ts";

/** Allers-retours avec le modèle ; passé `HURRY_MS`, il doit conclure. */
const MAX_ROUNDS = 14;
const HURRY_MS = 80_000;
const DEADLINE_MS = 125_000;
const CALL_MS = 60_000;

export type ChatOutcome =
  | { kind: "answer"; answer: string; result: ChatAnswer }
  | { kind: "question"; question: string; choices: string[]; result: ChatAnswer }
  | { kind: "failed"; reason: "timeout" | "invalid" };

/** Jetons facturés, ramenés au prix d'un jeton d'entrée plein (le cache coûte moins). */
export type ChatUsage = { inputTokens: number; outputTokens: number };

/** Ce que le modèle est en train de faire, pour l'écran d'attente. */
export type ChatStep = { outil: ChatCall["tool"]; sujet: string | null };

export type ChatDossier = {
  text: string;
  lines: readonly ActionLine[];
  rooms: readonly ActionRoom[];
  measured: readonly MeasuredRoom[];
  windows: number | null;
  lots: readonly { key: string; label: string }[];
  /** Unités d'un ouvrage ajouté, quand le dossier les limite. */
  units?: readonly DpgfUnit[];
  posts: (text: string | null, lot: string | null) => { postes: string[]; total: number };
  /** Articles du cahier des charges ; null : aucun déposé. */
  cctp: ((texts: readonly string[], rank: number | null) => CctpFound[]) | null;
};

type ToolContent = Anthropic.ToolResultBlockParam["content"];
type Ran = {
  result: unknown;
  steps: string[];
  /** Image ou document joint au résultat. */
  content?: ToolContent;
  /** L'outil a compris la demande mais n'a rien pu faire. */
  failed?: boolean;
};

const fr = (value: number, digits = 2) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Sujet d'une étape, montré pendant l'attente. */
function subjectOf(call: ChatCall): string | null {
  switch (call.tool) {
    case "mesurer":
      return call.names.slice(0, 3).join(", ") || call.level;
    case "chercher_bibliotheque":
      return call.texts.slice(0, 3).join(", ");
    case "lire_postes":
      return call.text ?? call.lot;
    case "chercher_cctp":
      return call.texts.slice(0, 3).join(", ") || null;
    default:
      return null;
  }
}

/** Travail d'une question : chiffrage et changements gardés pour la réponse. */
function workshop(input: { dossier: ChatDossier; library: ChatLibrary; images: PlanImages }) {
  const { dossier, library, images } = input;
  let pricing: ChatPricing | null = null;
  let actions: ChatAction[] = [];

  async function run(call: Exclude<ChatCall, { tool: "demander_precision" }>): Promise<Ran> {
    switch (call.tool) {
      case "calculer": {
        const r = evaluateExpression(call.expression, call.values);
        return r.ok
          ? { result: { valeur: r.value }, steps: [`Calcul : ${call.expression} = ${fr(r.value)}`] }
          : { result: { erreur: r.error }, steps: [], failed: true };
      }
      case "mesurer": {
        const out = measureRooms(dossier.measured, {
          names: call.names,
          level: call.level,
          heightMm: call.heightMm,
          windows: dossier.windows,
        });
        const { sol_m2, murs_m2, plinthes_ml } = out.totaux;
        const said = [
          sol_m2 === null ? null : `${fr(sol_m2)} m² de sol`,
          murs_m2 === null ? null : `${fr(murs_m2)} m² de murs`,
          plinthes_ml === null ? null : `${fr(plinthes_ml)} ml de plinthes`,
        ].filter(Boolean);
        return {
          result: out,
          steps: out.pieces.length
            ? [
                `Mesures : ${out.pieces.length > 6 ? `${out.pieces.length} pièces` : out.pieces.map((p) => p.nom).join(", ")} : ${said.join(", ")}`,
              ]
            : [],
          failed: out.pieces.length === 0,
        };
      }
      case "cloison": {
        const out = {
          ...partitionForModel(partitionTakeoff(call.input)),
          montants_mm: call.input.studWidthMm,
        };
        return { result: out, steps: out.etapes };
      }
      case "plafond": {
        const out = ceilingForModel(ceilingTakeoff(call.input));
        return { result: out, steps: out.etapes };
      }
      case "peinture": {
        const out = paintForModel(paintTakeoff(call.input));
        return {
          result: out,
          steps: [
            `Peinture : ${fr(out.murs_m2)} m² de murs, ${fr(out.plafonds_m2)} m² de plafonds`,
          ],
        };
      }
      case "carrelage": {
        const out = tileForModel(tileTakeoff(call.input));
        return {
          result: out,
          steps: [
            `Carrelage : ${fr(call.input.areaCm2 / 10_000)} m² + ${fr(call.input.wastePercent)} % de chutes = ${fr(out.surface_avec_chutes_m2)} m², ${fr(out.carreaux)} carreaux`,
          ],
        };
      }
      case "plinthes": {
        const metres = Math.round(skirtingTakeoff(call.input).lengthMm / 10) / 100;
        return { result: { plinthes_ml: metres }, steps: [`Plinthes : ${fr(metres)} ml`] };
      }
      case "toiture": {
        const { flatCm2, slopeBp } = call.input;
        const out = roofForModel(roofTakeoff(call.input));
        const more = [
          out.elements === null ? null : `${fr(out.elements)} tuiles ou ardoises`,
          out.rampant_m === null ? null : `rampant de ${fr(out.rampant_m)} m`,
        ].filter(Boolean);
        return {
          result: out,
          steps: [
            `Toiture : ${fr(flatCm2 / 10_000)} m² à plat × ${fr(out.coefficient, 3)} (pente de ${fr(slopeBp / 100, 1)} %) = ${fr(out.surface_reelle_m2)} m²${more.length ? `, ${more.join(", ")}` : ""}`,
          ],
        };
      }
      case "volume": {
        const out = volumeForModel(volumeTakeoff(call.input));
        const more = [
          out.volume_foisonne_m3 === null
            ? null
            : `${fr(out.volume_foisonne_m3)} m³ foisonnés (${fr(call.input.swellPercent ?? 0)} %)`,
          out.tonnes === null ? null : `${fr(out.tonnes)} t`,
          out.camions === null ? null : `${fr(out.camions)} camion${out.camions > 1 ? "s" : ""}`,
        ].filter(Boolean);
        return {
          result: out,
          steps: [
            `Volume : ${fr(out.volume_en_place_m3)} m³ en place${more.length ? `, ${more.join(", ")}` : ""}`,
          ],
        };
      }
      case "conditionnement": {
        const { baseMilli, perUnitMilli, coats, wastePercent, packMilli } = call.input;
        const out = packsForModel(packsTakeoff(call.input));
        return {
          result: out,
          steps: [
            `Fourniture : ${fr(baseMilli / 1000)} × ${fr(perUnitMilli / 1000, 3)}${coats > 1 ? ` × ${coats} couches` : ""}${wastePercent ? ` + ${fr(wastePercent)} %` : ""} = ${fr(out.besoin)}, soit ${fr(out.conditionnements)} × ${fr(packMilli / 1000, 3)}`,
          ],
        };
      }
      case "chercher_bibliotheque":
        return {
          result: await library.search(call.texts, call.trade),
          steps: [`Bibliothèque : ${call.texts.map((t) => `« ${t} »`).join(", ")}`],
        };
      case "chiffrer_ouvrages": {
        const found = await Promise.all(call.works.map((w) => library.work(w.code)));
        const likes = await Promise.all(
          call.works.map((w) => (w.likeCode ? library.work(w.likeCode) : null)),
        );
        const unknown = call.works.filter((_, at) => !found[at]).map((w) => w.code);
        if (unknown.length > 0) {
          return {
            result: { erreur: `codes inconnus : ${unknown.join(", ")}. Cherche ces ouvrages.` },
            steps: [],
            failed: true,
          };
        }
        pricing = priceChatWorks({
          works: call.works.flatMap(({ code: _, likeCode: __, ...w }, at) => {
            const work = found[at];
            return work ? [{ work, like: likes[at], ...w }] : [];
          }),
          crew: call.crew,
          hourCostCents: await library.hourCostCents(),
        });
        return {
          result: pricing,
          steps: [
            `Chiffrage : ${pricing.lignes.length} ouvrages, ${euros(pricing.total_centimes)} HT${pricing.heures === null ? "" : `, ${fr(pricing.heures)} h de pose`}`,
          ],
        };
      }
      case "lire_postes": {
        const out = dossier.posts(call.text, call.lot);
        return { result: out, steps: [], failed: out.total === 0 };
      }
      case "chercher_cctp": {
        const none = !dossier.cctp;
        const articles = dossier.cctp?.(call.texts, call.post) ?? [];
        return {
          result: none
            ? { erreur: "aucun cahier des charges déposé : l'artisan peut l'ajouter sous le DPGF" }
            : { articles },
          steps: articles.length
            ? [
                `Cahier des charges : ${articles.map((a) => `${a.article}${a.page ? ` (p. ${a.page})` : ""}`).join(" ; ")}`,
              ]
            : [],
          failed: articles.length === 0,
        };
      }
      case "regarder_plan": {
        const view = await images(call.file, call.page, call.zone);
        if (!view.ok) return { result: { erreur: view.error }, steps: [], failed: true };
        return {
          result: null,
          steps: [`Plan regardé : ${view.name}, page ${call.page}`],
          content: "document" in view ? [view.document] : view.blocks,
        };
      }
      case "proposer_actions": {
        const asked = call.input as {
          recommencer?: unknown;
          postes?: unknown;
          ajouts?: unknown;
        };
        // Les prix cités par code sont lus avant : le contrôle des changements n'attend rien.
        const items = [asked.postes, asked.ajouts].flatMap((x) => (Array.isArray(x) ? x : []));
        const codes = items
          .flatMap((x) => [x, ...(Array.isArray(x?.ouvrages) ? x.ouvrages : [])])
          .map((x) => x?.code_ouvrage)
          .filter((code): code is string => typeof code === "string");
        await Promise.all([...new Set(codes)].map((code) => library.work(code)));
        const { actions: next, errors } = resolveChatActions(asked, {
          lines: dossier.lines,
          rooms: dossier.rooms,
          lots: dossier.lots,
          units: dossier.units,
          priceOf: library.priceOf,
        });
        actions = mergeChatActions(asked.recommencer === true ? [] : actions, next);
        return {
          result: {
            prepares: next.map(describeChatAction),
            ...(errors.length ? { refuses: errors } : {}),
            changements_au_total: actions.length,
          },
          steps: [],
          failed: next.length === 0,
        };
      }
      case "chiffrer": {
        const out = priceForModel(
          priceSupplies(
            call.lines.map(({ label, quantityMilli, unitPriceCents }) => ({
              label,
              quantityMilli,
              unitPriceCents,
            })),
          ),
        );
        return { result: out, steps: [`Fournitures : ${euros(out.total_centimes)} HT`] };
      }
    }
  }
  return { run, done: () => ({ pricing, actions }) };
}

/** Dernier bloc du dernier message : ce qui précède est relu depuis le cache au tour suivant. */
function withCache(messages: readonly Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const last = messages.at(-1);
  if (!last || typeof last.content === "string") return [...messages];
  const blocks = last.content.map((block, at, all) =>
    at === all.length - 1 && (block.type === "text" || block.type === "tool_result")
      ? { ...block, cache_control: { type: "ephemeral" as const } }
      : block,
  );
  return [...messages.slice(0, -1), { ...last, content: blocks }];
}

/**
 * Pose la question au modèle avec le dossier et la conversation ; fait tourner les outils jusqu'à
 * la réponse ou la question de précision.
 */
export async function askPlanChat(input: {
  client: Anthropic;
  model: string;
  dossier: ChatDossier;
  /** Métiers de la bibliothèque MENAO, « code : nom ». */
  trades: string;
  history: Anthropic.MessageParam[];
  /** Résultats des réponses précédentes et page regardée, donnés avec la question. */
  context: string;
  question: string;
  library: ChatLibrary;
  images: PlanImages;
  usage: ChatUsage;
  onStep?: (step: ChatStep) => void;
}): Promise<ChatOutcome> {
  const started = Date.now();
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: `${CHAT_RULES}\n\nMétiers de la bibliothèque MENAO\n${input.trades}` },
    {
      type: "text",
      text: `<dossier>\n${input.dossier.text}\n</dossier>`,
      cache_control: { type: "ephemeral" },
    },
  ];
  const messages: Anthropic.MessageParam[] = [
    ...input.history,
    {
      role: "user",
      content: [
        ...(input.context ? [{ type: "text" as const, text: input.context }] : []),
        { type: "text", text: input.question },
      ],
    },
  ];
  const known = numbersIn([
    input.dossier.text,
    input.context,
    input.question,
    input.history.map((m) => m.content),
  ]);
  const shop = workshop(input);
  const steps: string[] = [];
  let returned = false;

  const conclude = (raw: unknown): { outcome: ChatOutcome } | { error: string } => {
    const parsed = chatAnswerFromTool(raw, steps, shop.done());
    if (!parsed.ok) return { error: parsed.error };
    const { answer, result } = parsed;
    const doubtful = unsourcedFigures(
      [answer, ...result.lignes.map((l) => `${fr(l.quantite)} ${l.unite}`)].join("\n"),
      known,
    );
    if (doubtful.length > 0 && !returned) {
      returned = true;
      return {
        error: `ces chiffres ne viennent d'aucun outil ni du dossier : ${doubtful.slice(0, 8).join(", ")}. Obtiens-les avec un outil, ou retire-les.`,
      };
    }
    if (doubtful.length > 0) {
      result.a_verifier = [
        `Chiffres non recalculés par MENAO : ${doubtful.slice(0, 4).join(", ")}.`,
        ...(result.a_verifier ?? []),
      ];
    }
    return { outcome: { kind: "answer", answer, result } };
  };

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const left = DEADLINE_MS - (Date.now() - started);
    if (left < 5_000) break;
    const response = await input.client.messages.create(
      {
        model: input.model,
        max_tokens: 10_000,
        system,
        tools: CHAT_TOOLS as unknown as Anthropic.Tool[],
        thinking: { type: "adaptive" },
        // Sonnet 5.6 est à « medium » par défaut, le 5.5 était à « high » : dit ici.
        output_config: { effort: "medium" },
        messages: withCache(messages),
      },
      { timeout: Math.min(CALL_MS, left), maxRetries: 1 },
    );
    const { usage } = response;
    input.usage.inputTokens += Math.round(
      usage.input_tokens +
        (usage.cache_creation_input_tokens ?? 0) * 1.25 +
        (usage.cache_read_input_tokens ?? 0) * 0.1,
    );
    input.usage.outputTokens += usage.output_tokens;
    if (response.stop_reason === "refusal") return { kind: "failed", reason: "invalid" };
    messages.push({ role: "assistant", content: response.content });
    const cut = response.stop_reason === "max_tokens";

    const uses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (uses.length === 0) {
      // Réponse en texte seul : gardée telle quelle.
      const text = response.content
        .flatMap((b) => (b.type === "text" ? [b.text] : []))
        .join("\n")
        .trim();
      const end = cut || !text ? { error: "" } : conclude({ reponse: text, titre: "Réponse" });
      if ("outcome" in end) return end.outcome;
      messages.push({
        role: "user",
        content: [
          {
            type: "text",
            text: end.error || "Réponse coupée : conclus maintenant, plus court, avec repondre.",
          },
        ],
      });
      continue;
    }

    const ran = await Promise.all(
      uses.map(async (use): Promise<{ block: Anthropic.ToolResultBlockParam } | ChatOutcome> => {
        const refuse = (error: string) => ({
          block: {
            type: "tool_result" as const,
            tool_use_id: use.id,
            is_error: true,
            content: error,
          },
        });
        if (cut) return refuse("appel coupé : fais plus court, en plusieurs fois");
        if (use.name === "repondre") {
          // Les autres outils du même tour finissent d'abord : la réponse attend le tour suivant.
          if (uses.length > 1) return refuse("réponds seul, une fois les autres résultats lus");
          const end = conclude(use.input);
          return "outcome" in end ? end.outcome : refuse(end.error);
        }
        const parsed = parseChatCall(use.name, use.input);
        if (!parsed.ok) return refuse(parsed.error);
        const { call } = parsed;
        if (call.tool === "demander_precision") {
          return {
            kind: "question",
            question: call.question,
            choices: call.choices,
            result: {
              titre: "Une précision",
              lignes: [],
              fournitures: [],
              total_centimes: null,
              etapes: steps.slice(0, 60),
            },
          };
        }
        input.onStep?.({ outil: call.tool, sujet: subjectOf(call) });
        try {
          const out = await shop.run(call);
          steps.push(...out.steps.filter((step) => !steps.includes(step)));
          numbersIn(out.result, known);
          return {
            block: {
              type: "tool_result",
              tool_use_id: use.id,
              ...(out.failed ? { is_error: true } : {}),
              content: out.content ?? JSON.stringify(out.result),
            },
          };
        } catch (error) {
          console.error("plan-chat : outil", call.tool, error instanceof Error ? error.name : "?");
          return refuse("calcul impossible avec ces valeurs");
        }
      }),
    );
    const end = ran.find((r): r is ChatOutcome => "kind" in r);
    if (end) return end;
    const content: Anthropic.ContentBlockParam[] = ran.flatMap((r) =>
      "block" in r ? [r.block] : [],
    );
    if (Date.now() - started > HURRY_MS || round >= MAX_ROUNDS - 3) {
      content.push({
        type: "text",
        text: "Le temps presse : conclus maintenant avec repondre, sur ce que tu as, en disant ce qui reste à faire.",
      });
    }
    messages.push({ role: "user", content });
  }
  return { kind: "failed", reason: "timeout" };
}
