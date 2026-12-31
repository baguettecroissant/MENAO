/**
 * Accueil du client connecté (ADR 0082) : ce qui l'attend sur ses chantiers et le message qui le
 * résume. Mêmes règles que « Mes chantiers » et la vue d'un chantier : action attendue (devis,
 * acompte, solde), réception à valider, levée des réserves signalée par l'artisan, invitation à
 * noter l'artisan.
 */
import { clientChantierAction } from "./chantier-progress";
import type { ChantierStatus } from "./chantier-state";
import type { PaymentStatus } from "./payment";
import { parisToday } from "./project";
import { reviewInvited } from "./review";

/** Dans l'ordre du parcours du chantier ; l'avis vient en dernier (il ne conditionne rien, F-27). */
/** Ordre de « À faire » : l'argent d'abord (lot 107), puis signature, réception et avis. */
export const CLIENT_TODO_KINDS = [
  "payer_acompte",
  "payer_demarrage",
  "payer_solde",
  "signer_devis",
  "devis_expire",
  "signer_avenant",
  "valider_reception",
  "confirmer_levee",
  "donner_avis",
] as const;
export type ClientTodoKind = (typeof CLIENT_TODO_KINDS)[number];

export type ClientTodo<T> =
  | { kind: "signer_devis" | "devis_expire"; quoteId: string; row: T }
  | { kind: "signer_avenant"; amountCents: number; row: T }
  | {
      kind: "payer_acompte" | "payer_demarrage" | "payer_solde";
      quoteId: string;
      amountCents: number;
      row: T;
    }
  | { kind: "valider_reception" | "confirmer_levee" | "donner_avis"; row: T };

export type ClientTodoChantier = {
  status: ChantierStatus;
  quoteId: string | null;
  quoteStatus: string | null;
  /** Fin de validité du devis envoyé : passée, une nouvelle version est à demander (F-491). */
  quoteValidUntil?: string | null;
  depositCents: number | null;
  depositStatus: PaymentStatus | null;
  balanceCents: number | null;
  balanceStatus: PaymentStatus | null;
  /** Paiement au démarrage des travaux (F-146). */
  startCents?: number | null;
  startStatus?: PaymentStatus | null;
  /** Avenant envoyé, à signer ou à refuser (F-461) : son total TTC ; rien sans avenant. */
  amendmentCents?: number | null;
  /** Levée des réserves signalée par l'artisan, pas encore confirmée (F-26). */
  liftSignaled: boolean;
  /** Avis déjà laissé sur ce chantier (F-28). */
  reviewed: boolean;
};

/**
 * Ce qui attend le client, dans l'ordre de CLIENT_TODO_KINDS : une entrée au plus par chantier, et
 * l'avenant à signer en plus.
 */
export function clientTodos<T extends ClientTodoChantier>(
  chantiers: readonly T[],
  today: string = parisToday(),
): ClientTodo<T>[] {
  const todos: ClientTodo<T>[] = [];
  for (const row of chantiers) {
    if (typeof row.amendmentCents === "number") {
      todos.push({ kind: "signer_avenant", amountCents: row.amendmentCents, row });
    }
    const action = clientChantierAction(row, today);
    if (action) todos.push({ ...action, row });
    else if (row.status === "travaux_termines") todos.push({ kind: "valider_reception", row });
    else if (row.status === "reserves_a_lever" && row.liftSignaled) {
      todos.push({ kind: "confirmer_levee", row });
    } else if (reviewInvited(row.status, row.reviewed)) todos.push({ kind: "donner_avis", row });
  }
  // Tri stable explicite : l'ordre des chantiers est gardé pour un même type.
  const rank = (kind: ClientTodoKind) => CLIENT_TODO_KINDS.indexOf(kind);
  return todos
    .map((todo, i) => ({ todo, i }))
    .sort((a, b) => rank(a.todo.kind) - rank(b.todo.kind) || a.i - b.i)
    .map(({ todo }) => todo);
}

export type ClientHomeSummary =
  | { kind: "actions"; count: number }
  | { kind: "a_jour" }
  | { kind: "demandes"; count: number }
  | { kind: "accueil" };

/**
 * Message d'accueil : actions qui attendent le client, sinon chantiers en cours sans action de sa
 * part, sinon demandes en attente de réponse ; l'accueil habituel sans chantier ni demande.
 */
export function clientHomeSummary(c: {
  todos: number;
  activeChantiers: number;
  awaitingRequests: number;
}): ClientHomeSummary {
  if (c.todos > 0) return { kind: "actions", count: c.todos };
  if (c.activeChantiers > 0) return { kind: "a_jour" };
  if (c.awaitingRequests > 0) return { kind: "demandes", count: c.awaitingRequests };
  return { kind: "accueil" };
}

/**
 * Chantiers dont la photo de métier change pour ne pas répéter celle du précédent (F-461) : un sur
 * deux pour un même métier. Un chantier avec sa propre photo n'est pas concerné.
 */
export function alternateCovers(
  rows: readonly { id: string; trade: string | null; hasPhoto: boolean }[],
): Set<string> {
  const seen = new Map<string, number>();
  const alternate = new Set<string>();
  for (const row of rows) {
    if (!row.trade || row.hasPhoto) continue;
    const n = seen.get(row.trade) ?? 0;
    if (n % 2 === 1) alternate.add(row.id);
    seen.set(row.trade, n + 1);
  }
  return alternate;
}
