/**
 * Données de l'accueil de l'espace pro (F-16, ADR 0131, 0185) en mode appli (ADR 0406) : même
 * lecture au serveur (premier affichage) et dans le navigateur ; mise en forme commune.
 */
import type { documentsToRenew } from "@menao/core";
import {
  SECRETARY_TODO_OUTCOMES,
  shortTitle,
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
  artisanTodo,
  collectedMoney,
  dashboardActivity,
  isAwaitingQuote,
  laterAppointments,
  levelProgress,
  nextReward,
  parsePlanUsage,
  parseTrialSummary,
  requestsAwaitingAnswer,
  spaceExamplesShown,
  teamCan,
  upcomingAgenda,
  type ChantierStatus,
  type TeamPosition,
} from "@menao/core";
import { parseGrade, parseWelcomeGift } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { formatMonthName } from "@/lib/format";
import { fetchAgendaItems, type AgendaActivity, type AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";
import { fetchMoneyLedger } from "./money-data";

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

export type DashboardAppointment = {
  kind: "visite" | "demarrage";
  chantierId: string;
  startsAt: string;
  title: string;
  place: string;
  /** Nom du client, quand il est connu. */
  client: string | null;
};

/** Appels à traiter pris par la secrétaire : combien, et combien d'urgents. */
export const callsToHandle = (calls: readonly { outcome: string | null }[]) => ({
  count: calls.length,
  urgent: calls.filter((c) => c.outcome === "urgent").length,
});

export type DashboardData = Awaited<ReturnType<typeof fetchDashboardData>>;

export const dashboardKey = (artisanId: string) => [...PRO_KEY, "accueil", artisanId] as const;

export async function fetchDashboardData(
  supabase: AgendaClient,
  space: Pick<DashboardSpace, "artisanId" | "teamPosition" | "examplesHiddenAt">,
  activity: AgendaActivity,
) {
  const now = new Date();
  const [
    ledger,
    { data: grade },
    { data: gift },
    { data: quotes, error: quotesError },
    { data: usage },
    { data: trial },
    { count: reviewsToAnswer },
    { data: calls },
  ] = await Promise.all([
    // Encaissé du mois et reste dû (F-491) : illisible, la carte du mois n'est pas montrée plutôt
    // que des montants faux. L'argent est au patron (ADR 0466).
    teamCan(space.teamPosition, "money")
      ? fetchMoneyLedger(supabase, space.artisanId).catch(() => null)
      : null,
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
    // Appels pris par la secrétaire, pas encore traités (ADR 0244), comme la pastille du menu.
    teamCan(space.teamPosition, "secretary")
      ? supabase
          .from("secretary_calls")
          .select("outcome")
          .eq("artisan_id", space.artisanId)
          .is("done_at", null)
          .in("outcome", [...SECRETARY_TODO_OUTCOMES])
          .limit(100)
      : Promise.resolve({ data: [] }),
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
  // Photo du chantier du jour : bucket privé, lien signé (règle 8).
  const workId = artisanDay(agenda, now).focus?.chantierId;
  const workPath = activity.chantiers.find((c) => c.chantier_id === workId)?.photo_path;
  const workPhotoUrl = workPath
    ? ((await supabase.storage.from("chantier-photos").createSignedUrl(workPath, 3600)).data
        ?.signedUrl ?? null)
    : null;
  return {
    activity,
    ledger: quotesError ? null : ledger,
    grade,
    gift,
    quotes: quotes ?? [],
    usage: parsePlanUsage(usage),
    trial: parseTrialSummary(trial),
    reviewsToAnswer: reviewsToAnswer ?? 0,
    calls: callsToHandle(calls ?? []),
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
    workPhoto: workId && workPhotoUrl ? { chantierId: workId, url: workPhotoUrl } : null,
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

const clientName = (c: ChantierRow) =>
  [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null;

/** Élément de la journée (accueil « ma journée ») avec l'étape de son chantier. */
export type DashboardDayItem = AgendaItem & { stage: ArtisanStage | null };

/** Le chantier du jour : jour de travaux, sinon démarrage. */
export type DashboardWork = {
  chantierId: string;
  title: string;
  place: string;
  client: string | null;
  photoUrl: string | null;
  tradeCode: string | null;
  stage: ArtisanStage | null;
  workDay: { index: number; count: number } | null;
};

/** Ce qu'une demande dit en une ligne dans « À faire maintenant », et son délai. */
export const requestFacts = (
  inbox: readonly (Pick<
    AgendaActivity["inbox"][number],
    "request_id" | "created_at" | "expires_at" | "client_first_name" | "ville_nom"
  > & {
    budget: AgendaActivity["inbox"][number]["budget"] | null;
    distance_km: number | null;
  })[],
) =>
  Object.fromEntries(
    inbox.map((r) => [
      r.request_id,
      {
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        km: r.distance_km === null ? null : Math.round(r.distance_km),
        detail: [
          [r.client_first_name, r.ville_nom].filter(Boolean).join(", "),
          r.budget && fr.proLive.home.budgets[r.budget],
        ]
          .filter(Boolean)
          .join(" · "),
      },
    ]),
  );

/** Contenu de l'accueil (chiffres, « À faire maintenant », rendez-vous, activité de l'année). */
export function dashboardModel(data: DashboardData, space: DashboardSpace, now: Date) {
  const patron = space.teamPosition === "patron";
  const money = teamCan(space.teamPosition, "money");
  const ledger = data.ledger ?? { payments: [], invoices: [], amendments: [], retentions: [] };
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
  // Activité (ADR 0185) : reste à payer sur les devis signés, soldes à réclamer.
  const activityInput = activityInputFromRows({
    ...ledger,
    quotes: data.quotes,
    chantiers,
  });
  const rows = agendaRows(chantiers);
  const awaitingQuote = rows.filter((c) => isAwaitingQuote(c.status as ChantierStatus));
  const appointments = upcomingAgenda(rows, now, 8).map(({ kind, at, row }) => ({
    kind,
    chantierId: row.chantier_id,
    startsAt: at,
    title: row.title,
    place: row.adresse || [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
    client: clientName(row),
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
      // Devis et montants : le chef n'y a pas accès (ADR 0240), rien ne l'y envoie.
      quotesToSend: (money ? awaitingQuote : []).map((c) => ({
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
  // Lot 102 (ADR 0444) : journée, encaissements en barres, documents à renouveler.
  const byId = new Map(chantiers.map((c) => [c.chantier_id, c]));
  const stageOf = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c ? artisanStage(c.status as ChantierStatus) : null;
  };
  const day = artisanDay(data.agenda, now);
  const workRow = day.focus?.chantierId ? byId.get(day.focus.chantierId) : undefined;
  const work: DashboardWork | null = workRow
    ? {
        chantierId: workRow.chantier_id,
        title: workRow.title,
        place: workRow.ville_nom ?? "",
        client: clientName(workRow),
        photoUrl: data.workPhoto?.chantierId === workRow.chantier_id ? data.workPhoto.url : null,
        tradeCode: workRow.trade_code,
        stage: stageOf(workRow.chantier_id),
        workDay: day.focus?.workDay ?? null,
      }
    : null;
  const paid = collectedMoney(ledger.payments, ledger.invoices);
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
      calls: data.calls,
      day: {
        items: day.items.map((i) => ({ ...i, stage: stageOf(i.chantierId) })),
        currentId: day.current?.id ?? null,
      },
      work,
      month: data.ledger
        ? {
            month,
            cents: bars.find((b) => b.current)?.cents ?? 0,
            previousMonth: formatMonthName(monthBefore(month, 1)),
            against: monthAgainstPrevious(bars.find((b) => b.current)?.cents ?? 0, previousCents),
            bars,
          }
        : null,
      renewals,
      latestReview: patron ? data.latestReview : null,
      requests: requestFacts(inbox),
      clients: Object.fromEntries(
        chantiers.map((c) => [
          c.chantier_id,
          [clientName(c), c.ville_nom].filter(Boolean).join(", "),
        ]),
      ),
    },
    grade:
      patron && grade && gradeProgress
        ? {
            xp: grade.xp,
            nextXp: gradeProgress.next?.xpMin ?? null,
            newBadge: grade.badges.some((b) => b.unlocked_at && !b.seen),
            reward: (() => {
              const next = nextReward(gradeLevels, grade.level);
              return next?.reward ? { points: Math.max(0, next.xpMin - grade.xp) } : null;
            })(),
          }
        : null,
    firstName: space.firstName,
    missingPhoto: space.missingPhoto,
    notices: patron ? space.notices : [],
    visible: !patron || space.visible,
    appointments: laterAppointments(
      appointments.map((a) => ({ ...a, at: a.startsAt })),
      now,
    ).slice(0, 4),
    todo,
    activity: dashboardActivity(activityInput, Number(month.slice(0, 4)), now),
  };
}
