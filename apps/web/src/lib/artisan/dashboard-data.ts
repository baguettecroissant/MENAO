/**
 * Données de l'accueil de l'espace pro (F-16, ADR 0131, 0185) en mode appli (ADR 0406) : même
 * lecture au serveur (premier affichage) et dans le navigateur ; mise en forme commune.
 */
import type { documentsToRenew } from "@menao/core";
import {
  shortTitle,
  activityCurrentMonth,
  artisanDay,
  artisanStage,
  daysUntil,
  monthAgainstPrevious,
  monthBefore,
  parisMonth,
  previousMonthCents,
  revenueBars,
  type AgendaItem,
  type ArtisanStage,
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
  nextReward,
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
import { fetchAgendaItems, type AgendaActivity, type AgendaClient } from "./agenda-data";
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
  const now = new Date();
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
  // Lot 102 (ADR 0444) : journée (agenda d'hier à demain, filtré sur aujourd'hui), dernier avis
  // sans réponse, dates de fin des documents surveillés.
  const [agenda, { data: latestReview }, { data: documents }] = await Promise.all([
    fetchAgendaItems(
      supabase,
      space.artisanId,
      new Date(now.getTime() - 86_400_000),
      new Date(now.getTime() + 86_400_000),
      undefined,
      activity,
    ).catch(() => [] as AgendaItem[]),
    supabase
      .from("reviews")
      .select("id, author_name, score, comment")
      .eq("artisan_id", space.artisanId)
      .eq("status", "publie")
      .is("reply", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("artisan_documents")
      .select("type, status, date_fin")
      .eq("artisan_id", space.artisanId)
      .eq("status", "valide"),
  ]);
  // Photo du chantier du jour (sinon du prochain rendez-vous) : bucket privé, lien signé (règle 8).
  const heroChantierId = heroCandidate(agenda, activity, now);
  const heroPath = activity.chantiers.find((c) => c.chantier_id === heroChantierId)?.photo_path;
  const heroPhotoUrl = heroPath
    ? ((await supabase.storage.from("chantier-photos").createSignedUrl(heroPath, 3600)).data
        ?.signedUrl ?? null)
    : null;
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
    agenda,
    latestReview: latestReview
      ? {
          id: latestReview.id,
          authorName: latestReview.author_name,
          score: latestReview.score,
          comment: latestReview.comment,
        }
      : null,
    documents: documents ?? [],
    heroPhoto:
      heroChantierId && heroPhotoUrl ? { chantierId: heroChantierId, url: heroPhotoUrl } : null,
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

type ChantierRow = AgendaActivity["chantiers"][number];

const agendaRows = (chantiers: readonly ChantierRow[]) =>
  chantiers.map((c) => ({
    ...c,
    appointmentAt: c.appointment_at as string | null,
    startAt: c.start_at as string | null,
    particulierId: c.particulier_id,
  }));

/**
 * Chantier de la carte du haut (lot 102) : celui du jour (jour de travaux, sinon démarrage), sinon
 * celui du prochain rendez-vous ; null s'il n'y en a pas (la carte montre alors une demande).
 */
function heroCandidate(agenda: readonly AgendaItem[], activity: AgendaActivity, now: Date) {
  const { focus } = artisanDay(agenda, now);
  if (focus?.chantierId) return focus.chantierId;
  return upcomingAgenda(agendaRows(activity.chantiers), now, 1)[0]?.row.chantier_id ?? null;
}

const clientName = (c: ChantierRow) =>
  [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null;

/** Élément de la journée (accueil « ma journée ») avec l'étape de son chantier. */
export type DashboardDayItem = AgendaItem & { stage: ArtisanStage | null };

/** Carte du haut : chantier du jour, prochain rendez-vous ou demande la plus pressée. */
export type DashboardHero =
  | {
      kind: "chantier";
      chantierId: string;
      title: string;
      place: string;
      client: string | null;
      photoUrl: string | null;
      tradeCode: string | null;
      stage: ArtisanStage | null;
      workDay: { index: number; count: number } | null;
    }
  | {
      kind: "rdv";
      chantierId: string;
      appointment: "visite" | "demarrage";
      startsAt: string;
      title: string;
      place: string;
      client: string | null;
      photoUrl: string | null;
      tradeCode: string | null;
      stage: ArtisanStage | null;
    }
  | {
      kind: "demande";
      requestId: string;
      title: string;
      place: string;
      tradeCode: string | null;
      createdAt: string;
      expiresAt: string;
    };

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
  const rows = agendaRows(chantiers);
  const awaitingQuote = rows.filter((c) => isAwaitingQuote(c.status as ChantierStatus));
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
        title: r.summary ? shortTitle(r.summary) : r.trade_label,
        place: [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
      })),
      appointments: appointments.map((a) => ({ ...a, at: a.startsAt })),
      quotesToSend: awaitingQuote.map((c) => ({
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
  // Lot 102 (ADR 0444) : journée, carte du haut, encaissements en barres, documents à renouveler.
  const byId = new Map(chantiers.map((c) => [c.chantier_id, c]));
  const stageOf = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c ? artisanStage(c.status as ChantierStatus) : null;
  };
  const day = artisanDay(data.agenda, now);
  const heroId = heroCandidate(data.agenda, data.activity, now);
  const heroRow = heroId ? byId.get(heroId) : undefined;
  const photoUrl = data.heroPhoto?.chantierId === heroId ? data.heroPhoto.url : null;
  const nextAppointment = appointments[0];
  const pressing = requestsAwaitingAnswer(inbox, now).sort(
    (x, y) => Date.parse(x.expires_at) - Date.parse(y.expires_at),
  )[0];
  const hero: DashboardHero | null =
    heroRow && day.focus?.chantierId === heroId
      ? {
          kind: "chantier",
          chantierId: heroRow.chantier_id,
          title: heroRow.title,
          place: heroRow.ville_nom ?? "",
          client: clientName(heroRow),
          photoUrl,
          tradeCode: heroRow.trade_code,
          stage: stageOf(heroRow.chantier_id),
          workDay: day.focus.workDay ?? null,
        }
      : heroRow && nextAppointment && nextAppointment.chantierId === heroId
        ? {
            kind: "rdv",
            chantierId: heroRow.chantier_id,
            appointment: nextAppointment.kind,
            startsAt: nextAppointment.startsAt,
            title: heroRow.title,
            place: heroRow.ville_nom ?? nextAppointment.place,
            client: clientName(heroRow),
            photoUrl,
            tradeCode: heroRow.trade_code,
            stage: stageOf(heroRow.chantier_id),
          }
        : pressing
          ? {
              kind: "demande",
              requestId: pressing.request_id,
              title: pressing.summary ? shortTitle(pressing.summary) : pressing.trade_label,
              place: [pressing.code_postal, pressing.ville_nom].filter(Boolean).join(" "),
              tradeCode: pressing.trade_code,
              createdAt: pressing.created_at,
              expiresAt: pressing.expires_at,
            }
          : null;
  const paid = data.payments
    .filter((p) => p.status === "paye")
    .map((p) => ({ amountCents: p.amount_cents, paidAt: p.paid_at }));
  const bars = revenueBars(paid, now);
  const previousCents = previousMonthCents(paid, now);
  const month = parisMonth(now);
  const renewals = patron
    ? space.documentsToRenew.flatMap((type) => {
        const doc = data.documents.find((d) => d.type === type && d.date_fin);
        return doc?.date_fin
          ? [{ type, dateFin: doc.date_fin, daysLeft: daysUntil(doc.date_fin, now) }]
          : [];
      })
    : [];
  return {
    live: {
      now,
      day: {
        items: day.items.map((i) => ({ ...i, stage: stageOf(i.chantierId) })),
        currentId: day.current?.id ?? null,
      },
      hero,
      month: {
        month,
        cents: bars.find((b) => b.current)?.cents ?? 0,
        previousMonth: formatMonthName(monthBefore(month, 1)),
        previousCents,
        against: monthAgainstPrevious(bars.find((b) => b.current)?.cents ?? 0, previousCents),
        bars,
        since:
          bars.length > 1
            ? { month: bars[0]!.month, cents: bars.reduce((s, b) => s + b.cents, 0) }
            : null,
      },
      renewals,
      latestReview: patron ? data.latestReview : null,
      requestWindows: Object.fromEntries(
        inbox.map((r) => [r.request_id, { createdAt: r.created_at, expiresAt: r.expires_at }]),
      ),
    },
    grade:
      patron && grade && gradeProgress
        ? {
            level: grade.level,
            xp: grade.xp,
            nextXp: gradeProgress.next?.xpMin ?? null,
            progress: gradeProgress.progress,
            badge: lastBadge?.code ?? null,
            newBadge: grade.badges.some((b) => b.unlocked_at && !b.seen),
            reward: (() => {
              const next = nextReward(gradeLevels, grade.level);
              return next?.reward
                ? { label: next.reward, points: Math.max(0, next.xpMin - grade.xp) }
                : null;
            })(),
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
        // Le chantier se choisit dans le menu du bouton, jamais d'office (07/12/2026).
        quote: "/pro/devis",
        forMyClient: true,
        quoteChoices: awaitingQuote.map((c) => ({
          href: `/pro/chantiers/${c.chantier_id}/devis`,
          title: c.title,
          place: [c.code_postal, c.ville_nom].filter(Boolean).join(" "),
        })),
        block: "/pro/agenda",
        share: patron ? "/pro/partager" : undefined,
      },
    },
  };
}
