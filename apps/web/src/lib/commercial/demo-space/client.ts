import "server-only";
import type { Database } from "@menao/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoAlerts, demoArtisan, demoArtisans, demoSignups } from "./artisans";
import { demoBrief, demoReports, demoTrades } from "./copilot";
import {
  demoAgenda,
  demoBooklets,
  demoCoverage,
  demoGuestbook,
  demoLeadTeam,
  demoPhones,
  demoScorecard,
  demoTodo,
} from "./field";
import {
  demoBilling,
  demoBonuses,
  demoGains,
  demoRibDate,
  demoResults,
  demoStatement,
  demoStatements,
} from "./money";
import {
  demoDay,
  demoHotContacts,
  demoPreparedSignups,
  demoFollowCounts,
  demoProspect,
  demoProspectMap,
  demoProspects,
  demoSearch,
  demoTour,
  demoTourCandidates,
  demoTours,
  demoTourStarts,
  type Args,
} from "./prospects";
import {
  demoAnnouncements,
  demoAppointments,
  demoChallenge,
  demoLaunchPlan,
  demoPace,
  demoTrainings,
  demoWeekReview,
} from "./team";

/**
 * Faux client de base de la démo de l'espace commercial (F-65, ADR 0344 ; données de la F-373,
 * ADR 0544) : `rpc` et `from(...)…` renvoient les données fictives de Sarah, comme le vrai client
 * (objet `{ data, error }`), sans réseau. Toute écriture, et toute lecture inconnue, est refusée.
 */

const READS: Record<string, (args?: Args) => unknown> = {
  commercial_day: demoDay,
  commercial_prospects: demoProspects,
  commercial_prospect: demoProspect,
  commercial_prospect_map: demoProspectMap,
  commercial_follow_counts: demoFollowCounts,
  commercial_search: demoSearch,
  commercial_tour_starts: demoTourStarts,
  commercial_tour_candidates: demoTourCandidates,
  commercial_tour: demoTour,
  commercial_hot_contacts: demoHotContacts,
  commercial_prepared_signups: demoPreparedSignups,
  commercial_my_artisans: demoArtisans,
  commercial_artisan: demoArtisan,
  commercial_artisan_alerts: demoAlerts,
  my_commercial_signups: demoSignups,
  commercial_results: demoResults,
  commercial_bonuses_list: demoBonuses,
  commercial_gains: demoGains,
  commercial_statements_list: demoStatements,
  commercial_statement: demoStatement,
  commercial_pace: demoPace,
  commercial_week_review: demoWeekReview,
  commercial_current_challenge: demoChallenge,
  commercial_announcements: demoAnnouncements,
  my_launch_plan: demoLaunchPlan,
  commercial_agenda: demoAgenda,
  commercial_todo: demoTodo,
  commercial_phones: demoPhones,
  commercial_guestbook: demoGuestbook,
  commercial_scorecard: demoScorecard,
  commercial_coverage: demoCoverage,
  lead_team: demoLeadTeam,
};

/** Lignes d'une table lue par les écrans (filtres `eq` et `in` déjà notés). */
function table(name: string, eq: Args, inList: Record<string, unknown[]>): unknown {
  switch (name) {
    case "commercial_appointments":
      return demoAppointments();
    case "commercial_booklets":
      return demoBooklets();
    case "commercial_trainings":
      return demoTrainings();
    // Aucune tournée en cours : l'écran propose d'en préparer une.
    case "commercial_tours":
      return eq.status === "terminee" ? demoTours() : [];
    case "commercial_billing":
      return demoBilling();
    case "commercial_onboarding":
      return { rib_depose_le: demoRibDate() };
    case "commercial_invoices":
      return demoStatements().filter((s) => s.invoice_mode === eq.mode);
    case "prospect_briefs":
      return demoBrief(eq.prospect_id);
    case "prospect_reports":
      return demoReports(eq.prospect_id);
    case "trades":
      return demoTrades(inList.code);
    default:
      return [];
  }
}

const REFUSED = {
  data: null,
  error: { message: "Démo : rien n'est enregistré.", code: "demo" },
};

export function demoClient(): SupabaseClient<Database> {
  const query = (name: string) => {
    const eq: Args = {};
    const inList: Record<string, unknown[]> = {};
    let limit = Infinity;
    let single = false;
    let write = false;
    const chain =
      (fn?: (...a: unknown[]) => void) =>
      (...a: unknown[]) => {
        fn?.(...a);
        return proxy;
      };
    const proxy: unknown = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "then") {
            const found = write ? null : table(name, eq, inList);
            const rows = Array.isArray(found) ? found.slice(0, limit) : found ? [found] : [];
            const result = write
              ? REFUSED
              : { data: single ? (rows[0] ?? null) : rows, error: null };
            return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
              Promise.resolve(result).then(resolve, reject);
          }
          if (prop === "eq") return chain((column, value) => (eq[String(column)] = value));
          if (prop === "in") {
            return chain((column, values) => (inList[String(column)] = values as unknown[]));
          }
          if (prop === "limit") return chain((n) => (limit = Number(n)));
          if (prop === "maybeSingle" || prop === "single") return chain(() => (single = true));
          if (["insert", "update", "upsert", "delete"].includes(String(prop))) {
            return chain(() => (write = true));
          }
          return chain();
        },
      },
    );
    return proxy;
  };
  const client = {
    rpc: (name: string, args?: Args) => {
      const data = READS[name]?.(args) ?? null;
      return Promise.resolve(data === null ? REFUSED : { data, error: null });
    },
    from: query,
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
  return client as unknown as SupabaseClient<Database>;
}
