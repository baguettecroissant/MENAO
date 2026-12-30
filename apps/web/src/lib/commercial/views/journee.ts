import "server-only";
import {
  commercialMoneyTodo,
  commercialPushPrefs,
  parisLocalToDate,
  parisToday,
  partnerLinks,
  sortCommercialAlerts,
  upcomingTotal,
  type CommercialAlertKind,
} from "@menao/core";
import { parseMyLaunchPlan } from "@menao/validation";
import type { Route } from "next";
import type { ArtisanAlert } from "@/components/commercial/field/artisan-alerts";
import type { TourStart } from "@/components/commercial/field/tour-planner";
import type { Announcement } from "@/components/commercial/team/announcement-card";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { shownActions } from "@/lib/commercial/coach";
import { getGains } from "@/lib/commercial/gains";
import { demoOnboarding, getOnboarding } from "@/lib/commercial/onboarding";
import { getCommercialPace } from "@/lib/commercial/pace";
import { getTour } from "@/lib/commercial/tour";
import { parisInputValues } from "@/lib/format";
import type { CommercialLoader, CommercialParam, CommercialSpace } from "./types";

/**
 * Vues du groupe « journee » de l'espace commercial (navigation sans serveur, ADR 0418) : mêmes
 * lectures que les anciennes pages. « Aujourd'hui » est calculé ici, à l'heure du serveur, pour que
 * l'écran affiche le même jour que la page d'avant.
 */

/** Commercial sans fiche ou suspendu : mêmes messages que les pages. */
const access = (space: CommercialSpace) => ({
  commercial: space.commercial !== null,
  active: space.active,
});

/** Libellé d'une étape de « Bien démarrer » : son titre, ou « la formation » pour un module. */
function stepLabel(key: string | null): string | null {
  if (!key) return null;
  if (key.startsWith("module_")) return fr.commercialField.home.todo.formation;
  const steps = fr.commercialField.start.steps as Record<string, { title?: string }>;
  return steps[key]?.title ?? null;
}

/** « Ma journée » (F-65, lot 2, ADR 0206) : rendez-vous, relances, alertes, équipe et coach. */
async function loadDay(space: CommercialSpace) {
  const now = new Date().toISOString();
  const today = parisInputValues(now).date;
  // Lectures en parallèle (ADR 0396) : la journée, les rendez-vous de Manon (à partir
  // d'aujourd'hui, heure de Paris), « Vos artisans » et les annonces (ADR 0399).
  const [
    { data, error },
    { data: camille },
    { data: alertRows },
    { data: announcements },
    pace,
    gains,
    { data: statements },
    onboarding,
  ] = space.active
    ? await Promise.all([
        space.supabase.rpc("commercial_day"),
        space.supabase
          .from("commercial_appointments")
          .select("id, starts_at, kind, first_name, phone, email, address, city, trade, reason")
          .eq("status", "prevu")
          .gte("starts_at", parisLocalToDate(today, "00:00").toISOString())
          .order("starts_at")
          .limit(30),
        space.supabase.rpc("commercial_artisan_alerts"),
        space.supabase.rpc("commercial_announcements"),
        // Bandeau de l'accueil (ADR 0427) : la semaine et les gains du mois.
        getCommercialPace(space.supabase),
        getGains(space.supabase),
        // Argent qui attend et « Bien démarrer » (ADR 0452) : en tête de l'accueil.
        space.supabase.rpc("commercial_statements_list"),
        space.demo ? Promise.resolve(demoOnboarding()) : getOnboarding(space.supabase),
      ])
    : [
        { data: null, error: null },
        { data: null },
        { data: null },
        { data: null },
        null,
        null,
        { data: null },
        null,
      ];
  const items = data ?? [];
  const week = pace?.me.weeks.at(-1) ?? null;
  // Tournée en cours, pour la carte de l'accueil (ADR 0427).
  const { data: running } = space.active
    ? await space.supabase
        .from("commercial_tours")
        .select("id")
        .eq("status", "en_cours")
        .maybeSingle()
    : { data: null };
  const tour = running ? await getTour(space.supabase, running.id) : null;
  const nextStop = tour?.stops.find((s) => !s.visited_at) ?? null;
  const alerts: ArtisanAlert[] = sortCommercialAlerts(
    (alertRows ?? [])
      .filter((r) => ["fin_essai", "bloque", "lien"].includes(r.kind))
      .map((r) => ({
        kind: r.kind as CommercialAlertKind,
        subject: r.subject,
        entreprise: r.entreprise ?? "—",
        first_name: r.first_name,
        phone: r.phone,
        at: r.at,
        steps: r.steps ?? [],
      })),
  );
  // Bilan du lundi : proposé le lundi et le mardi (jour de Paris).
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  return {
    ...access(space),
    error: Boolean(error),
    now,
    today,
    advisor: space.account.firstName ?? "",
    week: week ? { done: week.valides, target: week.objectif || null } : null,
    monthCents: gains && !space.employee ? gains.mois_centimes : null,
    // « jusqu'à … à venir » sur la carte de la semaine (lot 106, ADR 0453).
    upcomingCents: gains && !space.employee ? upcomingTotal(gains.a_venir) : null,
    // Salarié : ni RIB, ni facture, ni prime (ADR 0645).
    money:
      onboarding && !space.employee
        ? commercialMoneyTodo({
            ribDone: onboarding.raw.ribDepositedOn !== null,
            billingDone: onboarding.raw.billingDone,
            statements: (statements ?? []).map((s) => ({
              id: s.id,
              period_end: s.period_end,
              total_cents: s.total_cents,
              invoice_mode: s.invoice_mode || null,
              paid_at: s.paid_at || null,
            })),
          })
        : null,
    start:
      onboarding && !onboarding.ready
        ? {
            done: onboarding.progress.done,
            total: onboarding.progress.total,
            next: stepLabel(onboarding.progress.next),
          }
        : null,
    tour: tour
      ? {
          done: tour.stops.filter((s) => s.visited_at).length,
          total: tour.stops.length,
          next: nextStop ? { nom: nextStop.nom, commune: nextStop.commune } : null,
        }
      : null,
    alerts,
    unread: ((announcements ?? []) as Announcement[]).find((a) => !a.read) ?? null,
    // Prochaine meilleure action (ADR 0398) : règles du cœur, sans IA.
    actions: shownActions(alerts, items, today, !space.employee),
    monday: weekday === 1 || weekday === 2,
    camille: camille ?? [],
    appointments: items.filter((i) => i.kind === "rdv"),
    followUps: items.filter((i) => i.kind !== "rdv"),
  };
}

/**
 * « Ma tournée » (F-194, ADR 0394) : la tournée en cours ; sinon les départs possibles et les
 * dernières tournées.
 */
async function loadTour(space: CommercialSpace) {
  if (!space.commercial || !space.active) {
    return { kind: "closed" as const, commercial: space.commercial !== null };
  }
  const link = partnerLinks(env.NEXT_PUBLIC_SITE_URL, space.commercial.code).pros;
  const { data: current } = await space.supabase
    .from("commercial_tours")
    .select("id")
    .eq("status", "en_cours")
    .maybeSingle();
  const tour = current ? await getTour(space.supabase, current.id) : null;
  if (tour) return { kind: "tour" as const, tour, link };

  const [{ data: starts }, { data: recent }] = await Promise.all([
    space.supabase.rpc("commercial_tour_starts"),
    space.supabase
      .from("commercial_tours")
      .select("id, created_at, commercial_tour_stops(outcome)")
      .eq("status", "terminee")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const startList: TourStart[] = (starts ?? [])
    .filter((s) => typeof s.lat === "number" && typeof s.lng === "number")
    .map((s) => ({ commune: s.commune, lat: s.lat, lng: s.lng, prospects: s.prospects }))
    .sort((a, b) => a.commune.localeCompare(b.commune, "fr"));
  return { kind: "plan" as const, starts: startList, recent: recent ?? [] };
}

/** Bilan d'une tournée (ADR 0394) ; tournée encore en cours : retour à « Ma tournée ». */
async function loadTourSummary(space: CommercialSpace, id: string | undefined) {
  const tour = space.active && id ? await getTour(space.supabase, id) : null;
  if (!tour) return { kind: "absent" as const };
  if (tour.status === "en_cours") {
    return { kind: "redirect" as const, to: "/commercial/tournee" as Route };
  }
  return { kind: "tour" as const, tour, firstName: space.account.firstName };
}

/** « Mon planning » (F-66, ADR 0208) : le tableau de lancement du commercial. */
async function loadPlanning(space: CommercialSpace) {
  const response = space.active ? await space.supabase.rpc("my_launch_plan") : null;
  const plan = response && !response.error ? parseMyLaunchPlan(response.data) : null;
  return { ...access(space), plan, today: parisToday() };
}

/** Annonces MENAO (F-199, ADR 0399), les plus récentes d'abord. */
async function loadAnnouncements(space: CommercialSpace) {
  const { data } = space.active
    ? await space.supabase.rpc("commercial_announcements")
    : { data: null };
  return { active: space.active, rows: (data ?? []) as Announcement[] };
}

/** Notifications du téléphone (F-196, ADR 0396) : types reçus ; la démo n'a pas de compte. */
async function loadNotifications(space: CommercialSpace) {
  const { data: auth } = space.demo ? { data: null } : await space.supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  const { data: profile } = userId
    ? await space.supabase
        .from("profiles")
        .select("notification_preferences")
        .eq("user_id", userId)
        .maybeSingle()
    : { data: null };
  return {
    active: space.active,
    prefs: commercialPushPrefs(profile?.notification_preferences),
  };
}

/** Vues du groupe « journee » de l'espace commercial (ADR 0418). */
export const journeeLoaders = {
  journee: loadDay,
  tournee: loadTour,
  "tournee-bilan": loadTourSummary,
  planning: loadPlanning,
  annonces: loadAnnouncements,
  // Réponse express à une objection (ADR 0398) : seul l'accès compte.
  // Le prénom et le code remplissent les textes du guide (F-464).
  objection: async (space: CommercialSpace) => ({
    active: space.active,
    firstName: space.account.firstName,
    code: space.commercial?.code ?? null,
  }),
  notifications: loadNotifications,
} satisfies Record<string, CommercialLoader>;

/** Vues de ce groupe qui prennent un paramètre d'adresse. */
export const journeeParams: Partial<Record<keyof typeof journeeLoaders, CommercialParam>> = {
  "tournee-bilan": "id",
};
