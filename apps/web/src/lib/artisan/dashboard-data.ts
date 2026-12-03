/**
 * Données de l'accueil de l'espace pro (F-16, ADR 0131, 0185) en mode appli (ADR 0406) : même
 * lecture au serveur (premier affichage) et dans le navigateur ; mise en forme commune.
 */
import type { documentsToRenew } from "@menao/core";
import {
  activityCurrentMonth,
  activityInputFromRows,
  activityYear,
  activityYears,
  artisanTodo,
  clientsAwaitingQuote,
  dashboardActivity,
  isAwaitingQuote,
  laterAppointments,
  levelProgress,
  monthToDateRevenue,
  parsePlanUsage,
  parseTrialSummary,
  requestsAwaitingAnswer,
  revenueTrend,
  spaceExamplesShown,
  upcomingAgenda,
  type ChantierStatus,
  type TeamPosition,
} from "@menao/core";
import { parseGrade, parseWelcomeGift } from "@menao/validation";
import { formatMonthName } from "@/lib/format";
import type { AgendaActivity, AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

export type DashboardSpace = {
  artisanId: string;
  teamPosition: TeamPosition;
  examplesHiddenAt: string | null;
  firstName: string | null;
  missingPhoto: boolean;
  visible: boolean;
  /** Fiche incomplète faute de paiements en ligne (visibilité, ADR 0241). */
  paymentsMissing: boolean;
  status: string;
  documentsToRenew: ReturnType<typeof documentsToRenew>;
  urssafMissing: boolean;
  /** Alertes du dossier (suspension, radiation), déjà rédigées. */
  notices: string[];
  /** Paiements en ligne ouverts (ADR 0387). */
  paymentsOpen: boolean;
};

export type DashboardData = Awaited<ReturnType<typeof fetchDashboardData>>;

export const dashboardKey = (artisanId: string) => [...PRO_KEY, "accueil", artisanId] as const;

export async function fetchDashboardData(
  supabase: AgendaClient,
  space: Pick<DashboardSpace, "artisanId" | "teamPosition" | "examplesHiddenAt">,
  activity: AgendaActivity,
) {
  const [
    { data: payments },
    { data: response },
    { data: grade },
    { data: gift },
    { data: quotes },
    { data: usage },
    { data: trial },
    { count: reviewsToAnswer },
  ] = await Promise.all([
    // Paiements (RLS : ceux des chantiers de l'artisan) : encaissé du mois, chiffre d'affaires.
    supabase.from("payments").select("chantier_id, quote_id, kind, status, amount_cents, paid_at"),
    // Temps de réponse moyen (F-10), sur les 6 derniers mois.
    supabase.rpc("my_response_stats"),
    // F-24 : carte « Mon grade MENAO ».
    supabase.rpc("artisan_grade"),
    // Cadeau de bienvenue du filleul à choisir (ADR 0154).
    supabase.rpc("my_welcome_gift"),
    // Devis (ADR 0185) : en attente de réponse, taux de signature, montant des devis signés.
    supabase.rpc("artisan_quotes"),
    // Demandes du mois face à la limite de la formule (ADR 0290).
    supabase.rpc("my_plan_usage"),
    // Bilan de l'essai (ADR 0431) : appels pris, devis préparés, impayés relancés.
    supabase.rpc("my_trial_summary"),
    // Avis publiés sans réponse de l'artisan (F-28).
    supabase
      .from("reviews")
      .select("id", { count: "exact", head: true })
      .eq("artisan_id", space.artisanId)
      .eq("status", "publie")
      .is("reply", null),
  ]);
  return {
    activity,
    payments: payments ?? [],
    response: response?.[0] ?? null,
    grade,
    gift,
    quotes: quotes ?? [],
    usage: parsePlanUsage(usage),
    trial: parseTrialSummary(trial),
    reviewsToAnswer: reviewsToAnswer ?? 0,
    // Rien reçu pour l'instant : carte vers les exemples (ADR 0184), pour le patron.
    examples:
      space.teamPosition === "patron" &&
      spaceExamplesShown({
        requests: activity.inbox.length,
        chantiers: activity.chantiers.length,
        hiddenAt: space.examplesHiddenAt,
      }),
  };
}

/** Contenu de l'accueil (chiffres, « À faire maintenant », rendez-vous, activité de l'année). */
export function dashboardModel(
  data: DashboardData,
  space: DashboardSpace,
  now: Date,
  yearParam: string | null,
) {
  const patron = space.teamPosition === "patron";
  const { chantiers, inbox } = data.activity;
  const grade = parseGrade(data.grade);
  const gradeLevels =
    grade?.levels.map((l) => ({
      level: l.level,
      xpMin: l.xp_min,
      reward: l.reward,
      rewardDetail: l.reward_detail,
    })) ?? [];
  const gradeProgress = grade ? levelProgress(gradeLevels, grade.xp) : null;
  const lastBadge = grade?.badges
    .filter((b) => b.unlocked_at)
    .sort((a, b) => (b.unlocked_at ?? "").localeCompare(a.unlocked_at ?? ""))[0];
  const revenue = monthToDateRevenue(
    data.payments
      .filter((p) => p.status === "paye")
      .map((p) => ({ amountCents: p.amount_cents, paidAt: p.paid_at })),
    now,
  );
  // Activité (ADR 0185) : chiffre d'affaires de l'année choisie, devis, chantiers, soldes.
  const activityInput = activityInputFromRows({
    payments: data.payments,
    quotes: data.quotes,
    chantiers,
  });
  const years = activityYears(activityInput.payments, now);
  const year = activityYear(yearParam, years);
  const rows = chantiers.map((c) => ({
    ...c,
    appointmentAt: c.appointment_at as string | null,
    startAt: c.start_at as string | null,
    particulierId: c.particulier_id,
  }));
  const awaitingQuote = rows.find((c) => isAwaitingQuote(c.status as ChantierStatus));
  const appointments = upcomingAgenda(rows, now, 8).map(({ kind, at, row }) => ({
    kind,
    chantierId: row.chantier_id,
    startsAt: at,
    title: row.title,
    place: row.adresse || [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
  }));
  const todo = artisanTodo(
    {
      requests: requestsAwaitingAnswer(inbox, now).map((r) => ({
        id: r.request_id,
        expiresAt: r.expires_at,
        title: r.summary || r.trade_label,
        place: [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
      })),
      appointments: appointments.map((a) => ({ ...a, at: a.startsAt })),
      quotesToSend: rows
        .filter((c) => isAwaitingQuote(c.status as ChantierStatus))
        .map((c) => ({
          chantierId: c.chantier_id,
          title: c.title,
          place: [c.code_postal, c.ville_nom].filter(Boolean).join(" "),
        })),
      documentsToRenew: patron ? space.documentsToRenew : [],
      urssafMissing: patron && space.urssafMissing && space.status !== "radie",
      // Paiements fermés jusqu'au lancement (ADR 0387) : rien à activer pour l'instant.
      paymentsMissing: space.paymentsOpen && patron && space.paymentsMissing,
      reviewsToAnswer: patron ? data.reviewsToAnswer : 0,
      welcomeGiftToChoose: patron && parseWelcomeGift(data.gift)?.status === "a_choisir",
    },
    now,
  );
  return {
    grade:
      patron && grade && gradeProgress
        ? {
            level: grade.level,
            xp: grade.xp,
            nextXp: gradeProgress.next?.xpMin ?? null,
            progress: gradeProgress.progress,
            badge: lastBadge?.code ?? null,
            newBadge: grade.badges.some((b) => b.unlocked_at && !b.seen),
          }
        : null,
    firstName: space.firstName,
    missingPhoto: space.missingPhoto,
    notices: patron ? space.notices : [],
    visible: !patron || space.visible,
    awaitingClients: clientsAwaitingQuote(rows),
    revenue: {
      cents: revenue.currentCents,
      trend: revenueTrend(revenue.currentCents, revenue.previousCents),
      previousMonth: formatMonthName(revenue.previousMonth),
    },
    responseTime: {
      minutes: data.response?.minutes ?? null,
      responses: data.response?.responses ?? 0,
    },
    appointments: laterAppointments(
      appointments.map((a) => ({ ...a, at: a.startsAt })),
      now,
    ).slice(0, 4),
    todo,
    activity: {
      data: dashboardActivity(activityInput, year, now),
      years,
      yearHref: (y: number) => `/pro/tableau-de-bord?annee=${y}`,
      currentMonth: activityCurrentMonth(year, now),
      chantierHref: (id: string) => `/pro/chantiers/${id}`,
      shortcuts: {
        quote: awaitingQuote ? `/pro/chantiers/${awaitingQuote.chantier_id}/devis` : "/pro/devis",
        block: "/pro/agenda",
        share: patron ? "/pro/profil" : undefined,
      },
    },
  };
}
