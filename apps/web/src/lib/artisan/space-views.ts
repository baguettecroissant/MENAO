import "server-only";
import {
  ACCOUNTANT_PERIODS,
  accountantPeriodRange,
  parseTeam,
  teamCan,
  type AccountantPeriod,
  type Team,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { artisanHours, calendarFeed } from "@/lib/artisan/agenda";
import { myMenaoScore } from "@/lib/artisan/score";
import { requireProSpace, requireTeamPermission } from "@/lib/artisan/space";
import { listTenders, tendersIncluded } from "@/lib/artisan/tenders";
import { SITE_URL } from "@/lib/site/seo";
import { mustRead } from "@/lib/supabase/must-read";

/**
 * Vues des autres écrans de l'espace pro (navigation sans serveur, lot C, ADR 0416) : équipe,
 * envoi au comptable, disponibilités, appels d'offres. Lues au premier chargement (page) et
 * d'avance quand leur lien est à l'écran. Mêmes droits que les pages.
 */

/** « Mon équipe » (F-89) : réservée au patron d'une formule à plusieurs comptes. */
export type TeamScreenView = { kind: "none" } | { kind: "team"; team: Team; you: string };

export async function loadTeamView(): Promise<TeamScreenView> {
  const space = await requireProSpace();
  if (space.teamPosition !== "patron") return { kind: "none" };
  // Une lecture ratée ne renvoie pas vers « Mon entreprise » : elle est refaite (ADR 0575).
  const team = parseTeam(await mustRead(() => space.supabase.rpc("my_team")));
  if (!team) return { kind: "none" };
  const you = [space.firstName, space.lastName].filter(Boolean).join(" ").trim() || fr.pro.team.you;
  return { kind: "team", team, you };
}

/** Envoi au comptable (F-63) : réglages, derniers envois, dépenses sans pièce. */
export async function loadAccountantView() {
  const { supabase, artisanId, today } = await requireTeamPermission("accounting");
  // Dépenses sans facture ni ticket de la période que part « Envoyer maintenant » (F-267) :
  // comptées pour les deux rythmes en même temps, le bon est retenu une fois les réglages lus.
  const missingIn = (period: AccountantPeriod) => {
    const range = accountantPeriodRange(period, today);
    return supabase
      .from("expenses")
      .select("id", { count: "exact", head: true })
      .eq("artisan_id", artisanId)
      .is("document_path", null)
      .gte("issued_on", range.start)
      .lte("issued_on", range.end);
  };
  const [{ data: settings }, { data: exports }, ...missing] = await Promise.all([
    supabase
      .from("accountant_settings")
      .select("enabled, email, period, include_invoices, include_expenses")
      .maybeSingle(),
    supabase
      .from("accountant_exports")
      .select(
        "id, kind, status, period_start, period_end, recipient, invoices_count, expenses_count, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(12),
    ...ACCOUNTANT_PERIODS.map(missingIn),
  ]);
  const period: AccountantPeriod = settings?.period ?? "mensuel";
  return {
    settings: settings ?? null,
    exports: exports ?? [],
    missing: missing[ACCOUNTANT_PERIODS.indexOf(period)]?.count ?? 0,
  };
}

export type AccountantView = Awaited<ReturnType<typeof loadAccountantView>>;

/** « Mes disponibilités » (F-44) : statut, horaires, absences, abonnement .ics. */
export async function loadAvailabilityView() {
  const space = await requireTeamPermission("agenda");
  const [hours, feed, score] = await Promise.all([
    artisanHours(),
    calendarFeed(),
    myMenaoScore(space.supabase),
  ]);
  return {
    availability: space.availability,
    paused: space.paused,
    availableFrom: space.availableFrom,
    visible: space.visibility.visible,
    hours,
    absences: space.absences,
    feedUrl: feed ? `${SITE_URL}/calendrier/${feed.token}.ics` : null,
    feedLastReadAt: feed?.last_read_at ?? null,
    /** Carte « Planning » du score MENAO, si le score existe. */
    planning: score ? { updatedAt: score.planning_updated_at } : null,
  };
}

export type AvailabilityView = Awaited<ReturnType<typeof loadAvailabilityView>>;

/** Appels d'offres (F-136) : onglet de Demandes, patron et chef d'équipe. */
export async function loadTendersView() {
  const { supabase, artisanId, teamPosition } = await requireTeamPermission("money");
  if (!teamCan(teamPosition, "requests")) return { kind: "refused" as const };
  const [included, tenders, { data: trades }, { data: myTrades }] = await Promise.all([
    tendersIncluded(supabase),
    listTenders(supabase),
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
  ]);
  return {
    kind: "tenders" as const,
    included,
    tenders,
    trades: trades ?? [],
    myTrades: (myTrades ?? []).map((m) => m.trade_code),
  };
}

export type TendersView = Awaited<ReturnType<typeof loadTendersView>>;
