import {
  clientHeroMood,
  clientHomeFigures,
  clientHomeSummary,
  clientTodos,
  isChantierFinished,
  requestsAwaitingAnswer,
  upcomingAgenda,
  type AgendaKind,
  type ChantierStatus,
  type ClientHeroMood,
  type ClientHomeFigures,
  type ClientHomeSummary,
  type ClientTodo,
  type LogementProgress,
} from "@menao/core";
import { loadMyChantiers, type ClientChantier, type Draft, type MyChantiers } from "./chantiers";
import { loadTradeCodes } from "./client-space";
import { loadLogementProgress } from "./logement";
import { loadSlotProposals, type SlotProposal } from "./requests";
import { supabase } from "./supabase";

const SHOWN_APPOINTMENTS = 3;

export type ClientHome = {
  firstName: string | null;
  summary: ClientHomeSummary;
  /** Chiffres serrés de l'accueil (refonte « Nette », lot 6) : en cours, prochain RDV… */
  figures: ClientHomeFigures;
  todos: ClientTodo<{ c: ClientChantier }>[];
  appointments: { kind: AgendaKind; at: string; c: ClientChantier }[];
  /** Chantiers en cours, les plus récents d'abord, et leur nombre total. */
  active: ClientChantier[];
  activeCount: number;
  awaitingRequests: number;
  /** Dernière recherche commencée sans demande envoyée. */
  draft: Draft | null;
  photoByPath: Map<string, string>;
  /**
   * Espace « vivant » (F-237) : l'ancien onglet « Mes chantiers » fusionné dans l'accueil
   * (demandes en attente, chantiers terminés), code du métier par projet, rendez-vous proposés
   * et avancement de « Mon logement ».
   */
  mine: MyChantiers;
  tradeCodes: Record<string, string>;
  proposals: SlotProposal[];
  logement: LogementProgress;
  /** Lumière du logo dans le bandeau (lot 97, `clientHeroMood`). */
  heroMood: ClientHeroMood;
};

/**
 * Accueil du client connecté (ADR 0082, F-237) : prénom, ce qui l'attend, prochains rendez-vous,
 * chantiers en cours, demandes en attente de réponse et chantiers terminés. Mêmes données que « Mes chantiers », règles
 * de `@menao/core`, lectures avec les droits du compte (RLS).
 */
export async function loadClientHome(): Promise<ClientHome | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const [mine, profile, reviews, lifts, proposals, logement] = await Promise.all([
    loadMyChantiers(),
    supabase.from("profiles").select("first_name").eq("user_id", userId).maybeSingle(),
    supabase.from("reviews").select("chantier_id").eq("particulier_id", userId),
    // Levée des réserves signalée par l'artisan, pas encore confirmée (F-26).
    supabase
      .from("receptions")
      .select("chantier_id")
      .not("lift_signaled_at", "is", null)
      .is("lifted_at", null),
    loadSlotProposals(),
    loadLogementProgress(),
  ]);
  if (!mine) return null;
  const tradeCodes = await loadTradeCodes(mine.chantiers.map((c) => c.project_id));
  const reviewed = new Set((reviews.data ?? []).map((r) => r.chantier_id));
  const liftSignaled = new Set((lifts.data ?? []).map((r) => r.chantier_id));
  const now = new Date();
  const rows = mine.chantiers.map((c) => ({
    c,
    status: c.status as ChantierStatus,
    quoteId: c.quote_id as string | null,
    quoteStatus: c.quote_status as string | null,
    depositCents: c.deposit_cents as number | null,
    depositStatus: c.deposit_status,
    balanceCents: c.balance_cents as number | null,
    balanceStatus: c.balance_status,
    startCents: c.start_payment_cents as number | null,
    startStatus: c.start_payment_status,
    appointmentAt: c.appointment_at as string | null,
    startAt: c.start_at as string | null,
    liftSignaled: liftSignaled.has(c.chantier_id),
    reviewed: reviewed.has(c.chantier_id),
  }));
  const todos = clientTodos(rows);
  const active = mine.chantiers.filter((c) => !isChantierFinished(c.status as ChantierStatus));
  const awaiting = requestsAwaitingAnswer(
    mine.requests.filter((r) => !r.chantier_id),
    now,
  );
  const awaitingRequests = awaiting.length;
  // Demandes urgentes encore sans réponse : lueur orangée du bandeau (lot 97).
  const awaitingProjects = [...new Set(awaiting.map((r) => r.project_id))];
  const { data: urgentRows } = awaitingProjects.length
    ? await supabase.from("projects").select("id").in("id", awaitingProjects).eq("urgence", true)
    : { data: [] };
  const urgentProjects = new Set((urgentRows ?? []).map((p) => p.id));
  return {
    firstName: profile.data?.first_name ?? null,
    summary: clientHomeSummary({
      todos: todos.length,
      activeChantiers: active.length,
      awaitingRequests,
    }),
    figures: clientHomeFigures(mine.chantiers, now),
    todos,
    appointments: upcomingAgenda(rows, now, SHOWN_APPOINTMENTS).map(({ kind, at, row }) => ({
      kind,
      at,
      c: row.c,
    })),
    active,
    activeCount: active.length,
    awaitingRequests,
    draft: mine.drafts[0] ?? null,
    photoByPath: mine.photoByPath,
    mine,
    tradeCodes,
    proposals,
    logement,
    heroMood: clientHeroMood({
      chantiers: mine.chantiers.length,
      requests: mine.requests.length,
      urgentAwaiting: awaiting.filter((r) => urgentProjects.has(r.project_id)).length,
      todoKinds: todos.map((todo) => todo.kind),
    }),
  };
}
