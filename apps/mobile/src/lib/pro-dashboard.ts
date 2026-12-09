import {
  shortTitle,
  activityInputFromRows,
  artisanDay,
  artisanStage,
  artisanTodo,
  daysUntil,
  previousMonthCents,
  revenueBars,
  type AgendaItem,
  type ArtisanStage,
  artisanVisibility,
  clientsAwaitingQuote,
  isAwaitingQuote,
  laterAppointments,
  documentsToRenew,
  monthToDateRevenue,
  requestsAwaitingAnswer,
  revenueTrend,
  spaceExamplesShown,
  subscriptionGrantsAccess,
  upcomingAgenda,
  type AgendaKind,
  type ChantierStatus,
  type MonitoredDocumentType,
  type RevenueTrend,
  type SubscriptionStatus,
  type TodoItem,
} from "@menao/core";
import { exampleDashboard } from "./example-data";
import { examplesActive } from "./examples";
import { loadUpcomingAgendaItems } from "./pro-agenda";
import { loadInbox, loadResponseStats, type InboxItem } from "./pro-requests";
import { countReviewsToAnswer, loadLatestReviewToAnswer } from "./pro-reviews";
import { signedUrl } from "./signed-urls";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { loadWelcomeGift } from "./welcome-gift";
import { PAYMENTS_OPEN } from "@menao/core";

/** Élément de la journée (accueil « ma journée », lot 101) : agenda du jour, dans l'ordre. */
export type DayItem = AgendaItem & { client?: string | null; stage: ArtisanStage | null };

/**
 * Carte du haut de l'accueil (lot 101) : le chantier du jour en photo ; sans chantier aujourd'hui,
 * le prochain rendez-vous, sinon la demande la plus pressée.
 */
export type DayHero =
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
      appointment: AgendaKind;
      startsAt: string;
      title: string;
      place: string;
      photoUrl: string | null;
      tradeCode: string | null;
    }
  | { kind: "demande"; request: InboxItem };

export type Dashboard = {
  firstName: string | null;
  suspended: boolean;
  radiated: { reason: string | null } | null;
  urssafMissing: boolean;
  /** Documents arrivant à échéance sans renouvellement déposé (F-51), comme sur le site. */
  documentsToRenew: MonitoredDocumentType[];
  /**
   * Visibilité auprès des particuliers d'un artisan validé (ADR 0124) : ce qui manque, sans
   * jamais parler d'abonnement dans l'application (règles d'Apple, CLAUDE.md règle 10).
   */
  visibility: { visible: boolean; missing: ("abonnement" | "paiements")[] } | null;
  awaitingClients: number;
  revenue: { cents: number; trend: RevenueTrend; previousMonth: string };
  responseTime: { minutes: number | null; responses: number };
  appointments: {
    kind: AgendaKind;
    chantierId: string;
    startsAt: string;
    title: string;
    place: string;
  }[];
  requests: InboxItem[];
  /** Avis publiés sans réponse (F-28), comme le compteur du menu du site. */
  reviewsToAnswer: number;
  /** « À faire maintenant » (ADR 0130) : ce qui attend une action, du plus urgent au moins urgent. */
  todo: TodoItem[];
  /** Rendez-vous des jours suivants (ceux du jour sont dans « À faire »). */
  later: Dashboard["appointments"];
  /** Paiements, devis et chantiers pour l'activité (ADR 0185), calculée par l'écran pour l'année choisie. */
  activityInput: ReturnType<typeof activityInputFromRows>;
  /** Premier chantier qui attend un devis (raccourci « Préparer un devis »). */
  quoteChantierId: string | null;
  /**
   * Exemples à proposer (ADR 0184) : artisan validé qui n'a encore reçu aucune demande ni aucun
   * chantier et ne les a pas masqués.
   */
  examplesShown: boolean;
  /** Lot 101 : documents à renouveler avec leur date de fin (alerte qui dit la cause). */
  renewals: { type: MonitoredDocumentType; dateFin: string; daysLeft: number }[];
  /** Encaissements des derniers mois en barres, et mois précédent entier. */
  bars: ReturnType<typeof revenueBars>;
  previousMonthCents: number;
  /** Journée de l'artisan (agenda du jour) et carte du haut. */
  day: DayItem[];
  currentDayItemId: string | null;
  hero: DayHero | null;
  /** Dernier avis publié sans réponse (« Nouvel avis de Camille »). */
  latestReview: { id: string; authorName: string; score: number; comment: string } | null;
};

type ChantierRow = {
  chantier_id: string;
  status: string;
  title: string;
  client_first_name: string | null;
  client_last_name: string | null;
  code_postal: string | null;
  ville_nom: string | null;
  trade_code: string | null;
  photo_path: string | null;
  request_photo_path?: string | null;
};

/**
 * Photo d'un chantier par lien signé (gardé tant qu'il est valable), la même que la fiche et la
 * liste (F-268) : photo de la demande (project-photos), sinon première photo du suivi.
 */
async function signedChantierPhoto(
  row: Pick<ChantierRow, "photo_path" | "request_photo_path"> | undefined,
): Promise<string | null> {
  if (!row) return null;
  return (
    (await signedUrl("project-photos", row.request_photo_path ?? null)) ??
    (await signedUrl("chantier-photos", row.photo_path))
  );
}

/**
 * Journée et carte du haut de l'accueil (lot 101) : éléments du jour (artisanDay, @menao/core),
 * chantier du jour avec sa dernière photo, sinon prochain rendez-vous, sinon demande la plus pressée.
 */
export async function dayAndHero(
  agenda: readonly (AgendaItem & { client?: string | null })[] | null,
  chantiers: readonly ChantierRow[],
  appointments: Dashboard["appointments"],
  awaiting: readonly InboxItem[],
  now: Date,
): Promise<Pick<Dashboard, "day" | "currentDayItemId" | "hero">> {
  const byId = new Map(chantiers.map((c) => [c.chantier_id, c]));
  const stageOf = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c ? artisanStage(c.status as ChantierStatus) : null;
  };
  const { items, focus, running } = artisanDay(agenda ?? [], now);
  const day = items.map((i) => ({ ...i, stage: stageOf(i.chantierId) }));
  const place = (c: ChantierRow) => [c.ville_nom].filter(Boolean).join(" ");
  const client = (c: ChantierRow) =>
    [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null;
  let hero: DayHero | null = null;
  const focusRow = focus?.chantierId ? byId.get(focus.chantierId) : undefined;
  if (focus && focusRow) {
    hero = {
      kind: "chantier",
      chantierId: focusRow.chantier_id,
      title: focusRow.title,
      place: place(focusRow),
      client: client(focusRow),
      photoUrl: await signedChantierPhoto(focusRow),
      tradeCode: focusRow.trade_code,
      stage: stageOf(focusRow.chantier_id),
      workDay: focus.workDay ?? null,
    };
  } else if (appointments[0]) {
    const a = appointments[0];
    const row = byId.get(a.chantierId);
    hero = {
      kind: "rdv",
      chantierId: a.chantierId,
      appointment: a.kind,
      startsAt: a.startsAt,
      title: a.title,
      place: row ? place(row) : a.place,
      photoUrl: await signedChantierPhoto(row),
      tradeCode: row?.trade_code ?? null,
    };
  } else {
    const pressing = [...awaiting].sort(
      (x, y) => Date.parse(x.expires_at) - Date.parse(y.expires_at),
    )[0];
    if (pressing) hero = { kind: "demande", request: pressing };
  }
  // « Maintenant » : seulement l'élément commencé, jamais le prochain (F-268, P2-13).
  return { day, currentDayItemId: running?.id ?? null, hero };
}

/**
 * Tableau de bord de l'artisan (F-16), comme sur le site : prénom, clients en attente de devis,
 * encaissé ce mois (paiements reçus sur son compte), temps de réponse, rendez-vous à venir,
 * dernières demandes et avis sans réponse. Mêmes règles que le site (`@menao/core`), lectures avec les
 * droits du compte (RLS).
 */
export async function loadDashboard(): Promise<Dashboard | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  if (examplesActive()) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name")
      .eq("user_id", userId)
      .maybeSingle();
    return exampleDashboard(profile?.first_name ?? null);
  }
  const [
    inbox,
    { data: chantiers },
    { data: payments },
    response,
    profile,
    artisan,
    reviewsToAnswer,
    subscription,
    welcomeGift,
    { data: quotes },
  ] = await Promise.all([
    loadInbox(),
    supabase.rpc("artisan_chantiers"),
    supabase.from("payments").select("chantier_id, quote_id, kind, status, amount_cents, paid_at"),
    loadResponseStats(),
    supabase.from("profiles").select("first_name").eq("user_id", userId).maybeSingle(),
    supabase
      .from("artisans")
      .select(
        "status, radiation_reason, connect_charges_enabled, examples_hidden_at, artisan_documents(type, status, date_fin)",
      )
      .eq("id", await myArtisanKey())
      .maybeSingle(),
    countReviewsToAnswer(),
    // Abonnement de l'artisan (lecture limitée à son compte, RLS).
    supabase.from("subscriptions").select("status, past_due_since").maybeSingle(),
    // Cadeau de bienvenue du filleul à choisir (ADR 0154).
    loadWelcomeGift(),
    // Devis (ADR 0185) : en attente de réponse, taux de signature, montant des devis signés.
    supabase.rpc("artisan_quotes"),
  ]);
  const now = new Date();
  // Journée (lot 101) : agenda d'hier à demain, filtré sur aujourd'hui (heure de Paris).
  const [agenda, latestReview] = await Promise.all([
    loadUpcomingAgendaItems(
      new Date(now.getTime() - 86_400_000),
      new Date(now.getTime() + 86_400_000),
    ),
    loadLatestReviewToAnswer(),
  ]);
  if (inbox === null) return null;
  const paid = (payments ?? [])
    .filter((p) => p.status === "paye")
    .map((p) => ({ amountCents: p.amount_cents, paidAt: p.paid_at }));
  const revenue = monthToDateRevenue(paid, now);
  const rows = (chantiers ?? []).map((c) => ({
    ...c,
    status: c.status as ChantierStatus,
    appointmentAt: c.appointment_at as string | null,
    startAt: c.start_at as string | null,
    particulierId: c.particulier_id,
  }));
  const appointments = upcomingAgenda(rows, now, 8).map(({ kind, at, row }) => ({
    kind,
    chantierId: row.chantier_id,
    startsAt: at,
    title: row.title,
    place: row.adresse || [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
  }));
  const awaiting = requestsAwaitingAnswer(inbox, now);
  const status = artisan.data?.status;
  const urssafMissing =
    status === "valide" &&
    !(artisan.data?.artisan_documents ?? []).some(
      (d) => d.type === "urssaf" && (d.status === "valide" || d.status === "en_attente"),
    );
  const renew =
    status === "valide" || status === "suspendu"
      ? documentsToRenew(artisan.data?.artisan_documents ?? [], now)
      : [];
  const visibility =
    status === "valide" && artisan.data
      ? (() => {
          const v = artisanVisibility({
            status: "valide",
            subscriptionActive: subscriptionGrantsAccess(
              (subscription.data?.status as SubscriptionStatus | undefined) ?? null,
              subscription.data?.past_due_since ?? null,
            ),
            connectChargesEnabled: artisan.data.connect_charges_enabled,
          });
          return {
            visible: v.visible,
            missing: v.missing.filter((m) => m !== "validation"),
          };
        })()
      : null;
  const todo = artisanTodo(
    {
      requests: awaiting.map((r) => ({
        id: r.request_id,
        expiresAt: r.expires_at,
        title: r.summary ? shortTitle(r.summary) : r.trade_label,
        place: [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
      })),
      appointments: appointments.map((a) => ({ ...a, at: a.startsAt })),
      quotesToSend: rows
        .filter((c) => isAwaitingQuote(c.status))
        .map((c) => ({
          chantierId: c.chantier_id,
          title: c.title,
          place: [c.code_postal, c.ville_nom].filter(Boolean).join(" "),
        })),
      documentsToRenew: renew,
      urssafMissing,
      // Paiements fermés jusqu'au lancement (ADR 0387) : rien à activer pour l'instant.
      paymentsMissing: PAYMENTS_OPEN && (visibility?.missing.includes("paiements") ?? false),
      reviewsToAnswer,
      welcomeGiftToChoose: welcomeGift?.status === "a_choisir",
    },
    now,
  );
  return {
    firstName: profile.data?.first_name ?? null,
    suspended: artisan.data?.status === "suspendu",
    // Radiation (ADR 0114) : l'espace reste accessible, le profil n'apparaît plus.
    radiated: artisan.data?.status === "radie" ? { reason: artisan.data.radiation_reason } : null,
    // Attestation URSSAF demandée depuis le 17 octobre 2026 (ADR 0115) : invitation à l'ajouter.
    urssafMissing,
    documentsToRenew: renew,
    visibility,
    awaitingClients: clientsAwaitingQuote(rows),
    revenue: {
      cents: revenue.currentCents,
      trend: revenueTrend(revenue.currentCents, revenue.previousCents),
      previousMonth: revenue.previousMonth,
    },
    responseTime: response ?? { minutes: null, responses: 0 },
    appointments: appointments.slice(0, 4),
    requests: awaiting.slice(0, 3),
    reviewsToAnswer,
    todo,
    later: laterAppointments(
      appointments.map((a) => ({ ...a, at: a.startsAt })),
      now,
    ).slice(0, 4),
    activityInput: activityInputFromRows({
      payments: payments ?? [],
      quotes: quotes ?? [],
      chantiers: chantiers ?? [],
    }),
    renewals: renew.flatMap((type) => {
      const doc = (artisan.data?.artisan_documents ?? []).find(
        (d) => d.type === type && d.status === "valide",
      );
      return doc?.date_fin
        ? [{ type, dateFin: doc.date_fin, daysLeft: daysUntil(doc.date_fin, now) }]
        : [];
    }),
    bars: revenueBars(paid, now),
    previousMonthCents: previousMonthCents(paid, now),
    ...(await dayAndHero(agenda, chantiers ?? [], appointments, awaiting, now)),
    latestReview,
    quoteChantierId: rows.find((c) => isAwaitingQuote(c.status))?.chantier_id ?? null,
    examplesShown:
      status === "valide" &&
      spaceExamplesShown({
        requests: inbox.length,
        chantiers: rows.length,
        hiddenAt: artisan.data?.examples_hidden_at ?? null,
      }),
  };
}
