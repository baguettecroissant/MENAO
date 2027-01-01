// Fil et gestes de l'assistante (F-422, ADR 0590) : ce qui a été dit, enregistrement et exécution
// des gestes. L'exécution passe par la session de la personne : la base revérifie tous ses droits.
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type AgentHeard,
  emptyAgentHeard,
  hearArtisan,
  hearMeasures,
  hearOwned,
} from "../../../packages/core/src/agent-heard.ts";
import {
  type AgentAction,
  type AgentActionView,
  agentInstant,
  agentInvoiceTwin,
  agentRefusal,
  sameAgentTarget,
} from "../../../packages/core/src/space-agent-actions.ts";
import { spellMenaoIn } from "../../../packages/core/src/menao-name.ts";
import type { AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import type { AgentMoment } from "../../../packages/core/src/space-agent-chat.ts";
import type { AgentMissionStep } from "../../../packages/core/src/space-agent-memory.ts";
import type { AgentFile } from "../../../packages/core/src/agent-files.ts";
import type { AgentAccount } from "./account.ts";
import type { AgentDone, AgentSettled } from "./agent.ts";
import { fileBlocks, type FilesDesk, type OpenFile, type Piece } from "./files.ts";

export type StoredAction = {
  id: string;
  kind: string;
  args: Record<string, unknown>;
  view: AgentActionView;
  status: "a_confirmer" | "programmee" | "faite" | "annulee" | "ecartee";
  reversible: boolean;
  done_at: string | null;
};
export type StoredMessage = {
  id: string;
  role: "artisan" | "assistante";
  status: "en_cours" | "terminee" | "echec";
  content: string;
  created_at: string;
  actions: StoredAction[];
  /** Photos, vidéos et documents joints. */
  fichiers?: AgentFile[];
  mission?: AgentMissionStep[] | null;
  /** Point du matin ou du soir, ou habitude, sans qu'il ait rien demandé. */
  moment?: AgentMoment | null;
  /** Dit pendant qu'elle l'appelait (F-510). */
  appel?: string | null;
  /** Nom de l'habitude. */
  habitude?: string | null;
};
export type AgentThread = {
  messages: StoredMessage[];
  rappels: Record<string, unknown>[];
  memoire: Record<string, unknown>[];
  reglages?: Record<string, unknown> | null;
};

/** Passé ce délai, un « oui » ne vaut plus pour la réponse d'avant : la carte reste à toucher. */
const FRESH_MS = 2 * 3_600_000;
/** Son point du matin se lit parfois à la pause de midi, celui du soir au réveil. */
const FRESH_MOMENT_MS = 14 * 3_600_000;

/** Gestes auxquels un « oui » écrit maintenant peut répondre : ceux de la toute dernière réponse. */
export function confirmable(messages: readonly StoredMessage[], now: Date): Set<string> {
  const last = messages.findLast((m) => m.role === "assistante");
  const fresh = last?.moment ? FRESH_MOMENT_MS : FRESH_MS;
  if (!last || now.getTime() - Date.parse(last.created_at) > fresh) return new Set();
  return new Set(last.actions.filter((a) => a.status === "a_confirmer").map((a) => a.id));
}

/**
 * Ce que l'artisan a dit dans ce fil, sa demande comprise, et les montants des cartes. Les mots de
 * l'assistante n'y valent un prix que s'il vient de les accepter (« oui, mets ça »).
 */
export function heardBefore(messages: readonly StoredMessage[], question: string): AgentHeard {
  const heard = emptyAgentHeard();
  let offered = "";
  for (const m of messages) {
    if (m.role === "artisan") {
      hearArtisan(heard, m.content, offered);
      continue;
    }
    offered = m.content;
    hearMeasures(heard, m.content);
    for (const { view } of m.actions) {
      hearMeasures(heard, view.texte ?? "");
      hearOwned(heard, (view.details ?? []).join("\n"));
      for (const line of view.tableau?.lignes ?? []) hearOwned(heard, line.prix ?? "");
    }
  }
  hearArtisan(heard, question, offered);
  return heard;
}

/** Messages repris pour le contexte. */
const HISTORY = 12;
export const threadLimit = HISTORY + 2;

const STATUS: Record<StoredAction["status"], (a: StoredAction) => string> = {
  a_confirmer: () => "préparé, pas encore confirmé",
  programmee: () => "accordé, part dans quelques minutes",
  faite: (a) => (a.reversible ? "fait, annulable" : "fait"),
  annulee: () => "annulé par l'artisan",
  ecartee: () => "écarté",
};

export function actionText(a: StoredAction, refs: Pick<AgentRefs, "ref">): string {
  const said = [...(a.view.details ?? []), a.view.texte ? `« ${a.view.texte} »` : null].filter(
    Boolean,
  );
  return `- [${refs.ref("geste", a.id)}] ${a.view.titre} : ${STATUS[a.status](a)}${said.length ? ` (${said.join(" ; ")})` : ""}`;
}

/**
 * Derniers échanges, datés (« demain » d'hier n'est plus demain), avec l'état de chaque geste.
 * `open` : pièces encore montrées ; les plus anciennes sont seulement dites.
 */
export function historyOf(
  messages: readonly StoredMessage[],
  refs: Pick<AgentRefs, "ref">,
  open: ReadonlyMap<string, OpenFile[]> = new Map(),
): Anthropic.MessageParam[] {
  const rows = messages.filter((m) => m.status !== "en_cours").slice(-HISTORY);
  while (rows[0] && rows[0].role !== "artisan" && !rows[0].moment) rows.shift();
  return rows.flatMap((m): Anthropic.MessageParam[] => [
    ...(m.moment
      ? [
          {
            role: "user" as const,
            content: `(${agentInstant(m.created_at)}) [MENAO, tout seul : ${
              m.moment === "habitude"
                ? `ton habitude « ${m.habitude ?? "retirée depuis"} »`
                : m.appel
                  ? `tu l'appelles pour le point du ${m.moment}, il décroche`
                  : `le point du ${m.moment}`
            }]`,
          },
        ]
      : []),
    spoken(m, refs, open),
  ]);
}

const spoken = (
  m: StoredMessage,
  refs: Pick<AgentRefs, "ref">,
  open: ReadonlyMap<string, OpenFile[]>,
): Anthropic.MessageParam =>
  m.role === "artisan"
    ? { role: "user", content: askedBefore(m, open.get(m.id), refs) }
    : {
        role: "assistant",
        content: [
          m.content || "(réponse interrompue)",
          ...(m.actions.length
            ? [`Gestes :\n${m.actions.map((a) => actionText(a, refs)).join("\n")}`]
            : []),
        ].join("\n"),
      };

function askedBefore(
  m: StoredMessage,
  open: readonly OpenFile[] | undefined,
  refs: Pick<AgentRefs, "ref">,
): Anthropic.MessageParam["content"] {
  const said = `(${agentInstant(m.created_at)}) ${m.content}`;
  if (open?.length) return [...fileBlocks(open, refs), { type: "text", text: said }];
  return m.fichiers?.length
    ? `${said}\n(pièces jointes que tu ne vois plus : s'il en reparle, demande-lui de les remettre)`
    : said;
}

const reason = (error: { code?: string; message?: string }) =>
  agentRefusal(error) ?? "impossible pour le moment";

export function actionDesk(input: {
  admin: SupabaseClient;
  asUser: SupabaseClient;
  userId: string;
  artisanId: string;
  messageId: string;
  refs: AgentRefs;
  /** Gestes des dernières réponses. */
  known: readonly StoredAction[];
  /** Ceux que l'artisan vient de confirmer d'un « oui » ; vide s'il a dit autre chose. */
  confirmed: ReadonlySet<string>;
  learn: AgentAccount["learn"];
  /** `false` : même ce que l'artisan lui a confié attend son accord (habitudes, F-510). */
  trusts?: boolean;
  /** Pièces jointes, copiées avec le geste qui les range. */
  files?: Pick<FilesDesk, "copy" | "drop">;
  /** Gestes de cette réponse, faits dans un passage d'avant (F-472). */
  earlier?: readonly StoredAction[];
  onAction?(action: StoredAction & { message_id: string }): void;
}) {
  const { admin, asUser, userId, refs } = input;
  let position = input.earlier?.length ?? 0;
  /** Cartes de cette réponse, à confirmer. */
  const prepared: StoredAction[] = (input.earlier ?? []).filter((a) => a.status === "a_confirmer");

  type Ran = {
    status: StoredAction["status"];
    reversible: boolean;
    /** Ce que le geste a créé. */
    resultat?: Record<string, unknown>;
    /** Devis repris dans la même réponse : la carte mise à jour, et ce qu'elle dit. */
    id?: string;
    fait?: string;
  };
  async function run(
    action: Pick<StoredAction, "id" | "kind" | "args" | "view">,
  ): Promise<{ done: AgentDone; card: Pick<StoredAction, "id" | "view"> }> {
    const { id, view } = action;
    const { data, error } = await asUser.rpc("assistant_run_action", { p_action_id: id });
    if (error) return { done: { ok: false, error: reason(error) }, card: action };
    const ran = data as Ran;
    // Déjà annulé ou écarté ailleurs : rien n'a été fait.
    if (ran.status !== "faite") {
      return {
        done: { ok: false, error: "ce geste n'attend plus de confirmation" },
        card: action,
      };
    }
    const made = ran.resultat ?? null;
    const learned = await input.learn(action, made);
    return {
      done: { ok: true, status: "faite", reversible: ran.reversible, learned },
      card: {
        id: ran.id ?? id,
        view: {
          ...view,
          ...(ran.fait ? { fait: ran.fait } : {}),
          ...(typeof made?.chantier_id === "string" ? { chantier: made.chantier_id } : {}),
          ...(typeof made?.numero === "string" ? { numero: made.numero } : {}),
          ...(typeof made?.courrier_id === "string" ? { courrier: made.courrier_id } : {}),
        },
      },
    };
  }

  /**
   * Facture alors qu'une autre attend déjà : elle la remplace, ou c'en est une autre. Rien n'est
   * supposé : deux factures pour un travail, ou une facture perdue, l'artisan le découvrirait trop tard.
   */
  function replacedInvoice(action: AgentAction): { id: string | null } | { error: string } {
    const waiting = [
      ...prepared,
      ...input.known.filter((a) => a.kind === "facture" && a.status === "a_confirmer"),
    ].filter((a) => !dropped.has(a.id));
    const asked = action.corrige?.toLowerCase();
    if (asked === "non") return { id: null };
    if (action.corrige) {
      const id = refs.id("geste", action.corrige);
      return waiting.some((a) => a.kind === "facture" && a.id === id)
        ? { id }
        : { error: `corrige : ${action.corrige} n'est pas une facture qui attend` };
    }
    const twin = agentInvoiceTwin(action, waiting);
    return twin
      ? {
          error: `une facture attend déjà d'être confirmée : [${refs.ref("geste", twin.id)}] ${twin.view.titre} (${twin.view.details.join(" ; ")}). Refais l'appel avec corrige : ce repère si la nouvelle la remplace, « non » si c'est une autre facture`,
        }
      : { id: null };
  }
  /** Cartes écartées pendant cette réponse. */
  const dropped = new Set<string>();

  /** Le même geste repris dans la même réponse corrige sa carte : jamais deux factures à confirmer. */
  async function rewrite(action: AgentAction, invoice: string | null): Promise<boolean> {
    const card = prepared.find((a) => a.id === invoice || sameAgentTarget(a, action));
    if (!card) return false;
    const { data } = await admin
      .from("assistant_actions")
      .update({ args: action.args, view: action.view })
      .eq("id", card.id)
      .eq("status", "a_confirmer")
      .select("id")
      .maybeSingle();
    if (!data) return false;
    Object.assign(card, { args: action.args, view: action.view });
    input.onAction?.({ ...card, message_id: "" });
    return true;
  }

  async function act(wanted: AgentAction): Promise<AgentDone> {
    let copies: Piece[] = [];
    if (wanted.fichiers) {
      try {
        copies = (await input.files?.copy(wanted)) ?? [];
      } catch {
        copies = [];
      }
      if (copies.length === 0)
        return { ok: false, error: "la pièce jointe n'a pas pu être rangée" };
    }
    const done = await record(wanted, copies);
    if (!done.ok) await input.files?.drop(copies);
    return done;
  }

  async function record(wanted: AgentAction, copies: readonly Piece[]): Promise<AgentDone> {
    const action = {
      ...wanted,
      args: { ...spellMenaoIn(wanted.args), ...(copies.length ? { pieces: copies } : {}) },
      view: spellMenaoIn(wanted.view),
    };
    let invoice: string | null = null;
    if (action.kind === "facture") {
      const found = replacedInvoice(action);
      if ("error" in found) return { ok: false, error: found.error };
      invoice = found.id;
    }
    if (!action.direct && (await rewrite(action, invoice))) {
      return {
        ok: true,
        status: "a_confirmer",
        reversible: false,
        learned: "remplace la carte préparée juste avant",
      };
    }
    position++;
    // Un nouveau message ou une nouvelle date remplace ce qui attendait d'être confirmé.
    const replaced = action.direct
      ? []
      : input.known.filter(
          (a) =>
            a.status === "a_confirmer" &&
            !dropped.has(a.id) &&
            (a.id === invoice || sameAgentTarget(a, action)),
        );
    if (replaced.length > 0) {
      await admin
        .from("assistant_actions")
        .update({ status: "ecartee" })
        .eq("user_id", userId)
        .eq("status", "a_confirmer")
        .in(
          "id",
          replaced.map((a) => a.id),
        );
      for (const a of replaced) {
        dropped.add(a.id);
        input.onAction?.({ ...a, message_id: "", status: "ecartee" });
      }
    }
    const { data, error } = await admin
      .from("assistant_actions")
      .insert({
        message_id: input.messageId,
        user_id: userId,
        artisan_id: input.artisanId,
        position,
        kind: action.kind,
        args: action.args,
        view: action.view,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "impossible pour le moment" };
    const id = String(data.id);
    const ran = action.direct ? await run({ ...action, id }) : null;
    let done: AgentDone = ran?.done ?? {
      ok: true,
      status: "a_confirmer",
      reversible: false,
      // De quoi la corriger plus loin dans la même réponse.
      learned: action.kind === "facture" ? `carte [${refs.ref("geste", id)}]` : null,
    };
    if (!done.ok) {
      // Un geste refusé ne laisse pas de carte. Réponse perdue en route alors qu'il est fait : elle reste.
      const { data: kept } = await admin
        .from("assistant_actions")
        .select("status, undo")
        .eq("id", id)
        .maybeSingle();
      if (kept?.status !== "faite") {
        await admin.from("assistant_actions").delete().eq("id", id).eq("status", "a_confirmer");
        return done;
      }
      done = { ok: true, status: "faite", reversible: kept.undo !== null };
    }
    // « J'arrive », nouvelles du chantier : l'artisan peut les lui avoir confiés (F-483). La base décide.
    let trusted: string | null = null;
    if (
      !ran &&
      input.trusts !== false &&
      (action.kind === "en_route" || action.kind === "journal_client")
    ) {
      const { data: given } = await asUser.rpc("assistant_trust_action", { p_action_id: id });
      const went = given as { status?: string; reversible?: boolean; fait?: string } | null;
      if (went?.status === "faite") {
        trusted = went.fait ?? action.view.fait;
        done = {
          ok: true,
          status: "faite",
          reversible: went.reversible === true,
          learned: `confié par l'artisan : ${trusted}`,
        };
      }
    }
    const card: StoredAction = {
      id: ran?.card.id ?? id,
      kind: action.kind,
      args: action.args,
      view: ran?.card.view ?? (trusted ? { ...action.view, fait: trusted } : action.view),
      status: done.status,
      reversible: done.reversible,
      done_at: done.status === "faite" ? new Date().toISOString() : null,
    };
    if (card.status === "a_confirmer") prepared.push(card);
    // Devis repris dans la même réponse : sa première carte change sur place.
    input.onAction?.({ ...card, message_id: card.id === id ? input.messageId : "" });
    return done;
  }

  async function settle(
    what: "confirmer" | "annuler",
    list: readonly string[],
  ): Promise<AgentSettled> {
    const said: string[] = [];
    let error = false;
    const refuse = (line: string) => {
      error = true;
      said.push(line);
    };
    for (const ref of list.slice(0, 12)) {
      const id = refs.id("geste", ref);
      const known = input.known.find((a) => a.id === id);
      if (!id || !known) {
        refuse(`${ref} : aucun geste récent à ce repère`);
        continue;
      }
      if (what === "annuler") {
        // Pas encore confirmé : il s'écarte ; déjà fait : il se défait, si c'est possible.
        const waiting = known.status === "a_confirmer" || known.status === "programmee";
        // Accordé, pas encore parti : le départ s'arrête d'abord.
        if (known.status === "programmee") {
          await asUser.rpc("assistant_action_hold", { p_action_id: id });
        }
        const { error: refused } = await asUser.rpc(
          waiting ? "assistant_drop_action" : "assistant_undo_action",
          { p_action_id: id },
        );
        if (refused) {
          refuse(`${known.view.titre} : PAS annulé, ${reason(refused)}`);
          continue;
        }
        if (!waiting) await input.learn(known);
        said.push(`${known.view.titre} : ${waiting ? "écarté" : "annulé"}`);
        input.onAction?.({
          ...known,
          message_id: "",
          status: waiting ? "ecartee" : "annulee",
          reversible: false,
        });
        continue;
      }
      if (known.status !== "a_confirmer") {
        refuse(`${known.view.titre} : refusé, ce geste n'attend plus de confirmation`);
      } else if (known.args.accord) {
        refuse(
          `${known.view.titre} : PAS fait. Avant chaque envoi, l'artisan coche lui-même sur la carte qu'il a tout vérifié, puis touche le bouton`,
        );
      } else if (!input.confirmed.has(id)) {
        refuse(`${known.view.titre} : PAS fait, l'artisan doit toucher la carte pour confirmer`);
      } else if (known.kind === "sms") {
        refuse(`${known.view.titre} : ce SMS part de son téléphone, il doit toucher la carte`);
      } else {
        const { done, card } = await run(known);
        if (!done.ok) {
          refuse(`${known.view.titre} : refusé, ${done.error}`);
          continue;
        }
        said.push(`${known.view.fait} : fait${done.learned ? `, ${done.learned}` : ""}`);
        input.onAction?.({
          ...known,
          ...card,
          message_id: "",
          status: "faite",
          reversible: done.reversible,
          done_at: new Date().toISOString(),
        });
      }
    }
    return { said, error };
  }

  return { act, settle };
}
