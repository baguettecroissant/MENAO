import {
  NO_CONVERSATION_BLOCK,
  paymentSchedule,
  scheduleStatus,
  EXAMPLE_HOURS,
  EXAMPLE_IDS,
  artisanTodo,
  availabilityStatus,
  clientsAwaitingQuote,
  exampleActivityInput,
  exampleAgendaItems,
  exampleChantier,
  exampleChantierRows,
  exampleConversations,
  exampleFollowUp,
  exampleGrade,
  companyCompliance,
  exampleHubFacts,
  exampleInbox,
  exampleInvoices,
  exampleMessages,
  examplePayments,
  examplePhotoKey,
  exampleProfile,
  exampleQuoteDraftLines,
  exampleQuoteRows,
  exampleRequest,
  exampleReviews,
  exampleScore,
  exampleSentQuote,
  addDays,
  DEFAULT_DEPOSIT_PERCENT,
  journalSummary,
  journalTimeline,
  laterAppointments,
  monthToDateRevenue,
  parisLocalToDate,
  parisToday,
  paymentProgress,
  profileStrength,
  requestsAwaitingAnswer,
  revenueTrend,
  upcomingAgenda,
  weekdayOf,
  type ExamplePhoto,
  previousMonthCents,
  revenueBars,
} from "@menao/core";
import type { ArtisanProfile, Grade } from "@menao/validation";
import { env } from "./env";
import { formatDayLabel, formatTime } from "./format";
import type { GradeView } from "./grade";
import type { Conversation, ConversationItem } from "./messages";
import type { Dashboard } from "./pro-dashboard";
import { requestFacts } from "./request-facts";
import type { AgendaWeek } from "./pro-agenda";
import type { ArtisanChantier, ArtisanChantierRow, ArtisanFollowUp } from "./pro-chantiers";
import type { ArtisanInvoice, ArtisanQuote } from "./pro-documents";
import type { QuoteDraft } from "./pro-quotes";
import type { InboxItem, Opportunity } from "./pro-requests";
import type { MyReviews } from "./pro-reviews";
import type { ProfileHub } from "./profile-hub";
import { hubStatuses } from "./profile-hub-status";
import type { ArtisanPage } from "./requests";

/**
 * Données d'exemple de l'application (ADR 0184), au format de chaque écran : mêmes demandes,
 * chantiers, devis, messages et avis fictifs que les pages d'exemples du site (`@menao/core`).
 * Les photos sont celles du site public (images de métiers, sans données personnelles).
 */

const PHOTOS: Record<ExamplePhoto, string> = {
  carrelage: "carreleur-400.webp",
  plomberie: "plombier-400.webp",
  chauffage: "chauffagiste-400.webp",
};
export const examplePhotoUrl = (path: string) => {
  const key = examplePhotoKey(path);
  return key ? `${env.siteUrl}/images/metiers/${PHOTOS[key]}` : null;
};
const photoUrls = (paths: readonly (string | null)[]) =>
  paths.flatMap((p) => {
    const url = p ? examplePhotoUrl(p) : null;
    return url ? [url] : [];
  });

// Les lignes des fonctions de la base sont typées sans null par la génération ; les exemples
// gardent leurs null (comme les vraies réponses), d'où les conversions ci-dessous.
export function exampleInboxItems(now = new Date()): InboxItem[] {
  return exampleInbox(now).map((r) => ({ ...r, photoUrl: null })) as unknown as InboxItem[];
}

/** Temps de réponse d'exemple, sur l'accueil et l'onglet Demandes. */
export const EXAMPLE_RESPONSE_STATS = { minutes: 38, responses: 6 } as const;

export function exampleChantierList(now = new Date()): ArtisanChantierRow[] {
  return exampleChantierRows(now) as unknown as ArtisanChantierRow[];
}

export function exampleOpportunity(id: string, now = new Date()): Opportunity | null {
  const detail = exampleRequest(id, now);
  return detail ? { detail, photoUrls: [], reputation: null, partners: [], size: null } : null;
}

export function exampleArtisanChantier(id: string, now = new Date()): ArtisanChantier | null {
  const detail = exampleChantier(id, now);
  if (!detail) return null;
  return {
    detail,
    photoUrls: [],
    sentQuote: detail.chantier.status === "devis_envoye" ? exampleSentQuote(now) : null,
    deposit: null,
    depositInvoice: null,
    startInvoice: null,
    hasDraft: id === EXAMPLE_IDS.chantierChauffeEau,
  };
}

export function exampleArtisanFollowUp(now = new Date()): ArtisanFollowUp {
  const f = exampleFollowUp(now);
  const entries = f.updates.map((u) => ({
    id: u.id,
    kind: u.kind,
    message: u.message,
    storagePath: u.storage_path,
    createdAt: u.created_at,
  }));
  const journal = journalSummary(entries);
  const invoice = f.invoices[0];
  return {
    coverUrl: null,
    depositPaid: true,
    journal,
    timeline: journalTimeline(entries),
    photoUrlByPath: Object.fromEntries(
      journal.photos.flatMap((p) => {
        const url = examplePhotoUrl(p);
        return url ? [[p, url] as const] : [];
      }),
    ),
    journalAuthors: {},
    photoUrls: photoUrls(journal.photos),
    documents: [
      {
        kind: "devis",
        numero: f.quote.numero,
        date: f.quote.signed_at,
        id: f.quote.id,
        signed: true,
      },
      ...(invoice
        ? [
            {
              kind: "acompte" as const,
              numero: invoice.numero,
              date: invoice.issued_on,
              id: invoice.id,
              signed: false,
            },
          ]
        : []),
    ],
    quote: { totalTtcCents: f.quote.total_ttc_cents, startDate: f.quote.start_date },
    // Échéancier d'exemple : 30 % à la signature, le solde à la réception (lot 101).
    schedule: scheduleStatus(
      paymentSchedule(f.quote.total_ttc_cents, 30).map((t) => ({
        trigger: t.trigger,
        percent: t.percent,
        amount_cents: t.amountCents,
      })),
      f.payments.map((p) => ({ kind: p.kind, status: p.status, paidAt: p.paid_at })),
    ),
    progress: paymentProgress(
      f.quote.total_ttc_cents,
      f.payments.map((p) => ({ status: p.status, amountCents: p.amount_cents })),
    ),
    finishedAt: null,
    receivedAt: null,
    balancePaidAt: null,
    balanceCents: null,
    reception: null,
    receptionPhotos: { reserve: [], levee: [] },
    review: null,
    openTicketId: null,
    clientRating: null,
    ratingsVisible: false,
  };
}

export function exampleQuoteDraft(id: string, now = new Date()): QuoteDraft | null {
  if (id !== EXAMPLE_IDS.chantierChauffeEau) return null;
  const chantier = exampleChantier(id, now);
  return {
    lines: exampleQuoteDraftLines(),
    appointmentAt: chantier?.appointment?.starts_at ?? null,
    saved: true,
    assujettiTva: true,
    conversation: false,
    voiceDraft: null,
    chantierTitle: chantier?.chantier.title ?? null,
    clientLine: chantier
      ? [
          [chantier.client.first_name, chantier.client.last_name].filter(Boolean).join(" "),
          chantier.ville_nom,
        ]
          .filter(Boolean)
          .join(", ") || null
      : null,
    logoMissing: false,
    defaultDeposit: DEFAULT_DEPOSIT_PERCENT,
  };
}

export function exampleQuoteList(now = new Date()): ArtisanQuote[] {
  return exampleQuoteRows(now) as unknown as ArtisanQuote[];
}

export function exampleConversationList(now = new Date()): ConversationItem[] {
  return exampleConversations(now).map((c) => ({ ...c, avatarUrl: null }));
}

export function exampleConversation(id: string, now = new Date()): Conversation | null {
  const c = exampleChantier(id, now);
  if (!c) return null;
  return {
    title: c.chantier.title,
    otherName: [c.client.first_name, c.client.last_name].filter(Boolean).join(" "),
    shortName: c.client.first_name ?? "",
    avatarUrl: null,
    phone: c.client.phone,
    chantierPath: `/pro-chantier/${id}`,
    lock: null,
    block: NO_CONVERSATION_BLOCK,
    messages: exampleMessages(id, now).map((m) => ({
      id: m.id,
      mine: m.mine,
      kind: "texte",
      body: m.body,
      url: null,
      hidden: false,
      read: m.read,
      day: formatDayLabel(m.created_at, now),
      time: formatTime(m.created_at),
    })),
  };
}

/** Rendez-vous d'exemple pris par la secrétaire (ADR 0232) : identifiant fixe, jamais en base. */
const EXAMPLE_SECRETARY_SLOT = EXAMPLE_IDS.creneauFournisseur.replace(/601$/, "602");

export function exampleAgendaWeek(monday: string, now = new Date()): AgendaWeek {
  const today = parisToday(now);
  const from = parisLocalToDate(monday, "00:00");
  const to = parisLocalToDate(addDays(monday, 7), "00:00");
  const clients = new Map(
    exampleChantierRows(now).map((c) => [
      c.chantier_id,
      [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null,
    ]),
  );
  // Visite prise par Manon le prochain jour ouvré, à 8 h, pour montrer la pastille.
  let next = addDays(today, 1);
  while (weekdayOf(next) > 5) next = addDays(next, 1);
  const camille = parisLocalToDate(next, "08:00");
  const secretary =
    camille >= from && camille < to
      ? [
          {
            id: EXAMPLE_SECRETARY_SLOT,
            kind: "creneau" as const,
            start: camille.toISOString(),
            durationMinutes: 60,
            title: "RDV pris par votre secrétaire : Sophie Lambert",
            place: null,
            chantierId: null,
            client: null,
            secretary: {
              reason: "Fuite sous l'évier",
              caller: "Sophie Lambert",
              callerPhone: null,
              city: "Antibes",
            },
          },
        ]
      : [];
  return {
    monday,
    today,
    availability: availabilityStatus({ paused: false, availableFrom: null, absences: [], today }),
    hours: [...EXAMPLE_HOURS],
    items: [
      ...exampleAgendaItems(from, to, now).map((i) => ({
        ...i,
        client: i.chantierId ? (clients.get(i.chantierId) ?? null) : null,
        secretary: null,
      })),
      ...secretary,
    ].sort((a, b) => a.start.localeCompare(b.start)),
    absences: [],
  };
}

export function exampleInvoiceList(now = new Date()): ArtisanInvoice[] {
  return exampleInvoices(now).map((i) => ({
    id: i.id,
    numero: i.numero,
    kind: i.kind,
    issuedOn: i.issued_on,
    totalTtcCents: i.total_ttc_cents,
    client: [i.document.client.first_name, i.document.client.last_name].join(" "),
    chantier: i.document.chantier.title,
  }));
}

export function exampleMyReviews(now = new Date()): MyReviews {
  const score = exampleScore();
  return {
    reviews: exampleReviews(now).map((r) => ({
      id: r.id,
      chantierId: r.chantier_id,
      authorName: r.author_name,
      score: r.score,
      quality: r.quality,
      delays: r.delays,
      communication: r.communication,
      cleanliness: r.cleanliness,
      valueForMoney: r.value_for_money,
      comment: r.comment,
      experienceOn: r.experience_on,
      status: r.status,
      moderationReason: r.moderation_reason,
      reply: r.reply,
      createdAt: r.created_at,
    })),
    score: {
      review_count: score.review_count,
      quality: score.quality,
      delays: score.delays,
      communication: score.communication,
      value_for_money: score.value_for_money,
      global: score.global_score,
    },
    chantierTitles: new Map(),
  };
}

/** Grade d'exemple : le vrai barème lu en base, avec une progression fictive de niveau 2. */
export function exampleGradeView(grade: Grade, now = new Date()): GradeView {
  const g = exampleGrade(grade, now);
  return {
    xp: g.xp,
    level: g.level,
    levels: g.levels.map((l) => ({
      level: l.level,
      xpMin: l.xp_min,
      reward: l.reward,
      rewardDetail: l.reward_detail,
    })),
    objectives: g.objectives,
    badges: g.badges,
    claimedLevels: [],
  };
}

function exampleArtisanProfile(name: string | null, now: Date): ArtisanProfile {
  return exampleProfile(name, now);
}

export function exampleMyPage(
  name: string | null,
  avatarUrl: string | null,
  now = new Date(),
): ArtisanPage {
  const profile = exampleArtisanProfile(name, now);
  return {
    profile,
    avatarUrl,
    photoUrls: photoUrls(profile.photos),
    reviews: exampleReviews(now).map((r) => ({
      id: r.id,
      author: r.author_name,
      createdAt: r.created_at,
      experienceOn: r.experience_on,
      score: r.score,
      comment: r.comment,
      reply: r.reply,
    })),
  };
}

export function exampleProfileHub(
  account: { firstName: string; lastName: string; email: string | null; avatarUrl: string | null },
  now = new Date(),
): ProfileHub {
  const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || null;
  const profile = exampleArtisanProfile(name, now);
  const score = exampleScore();
  const facts = exampleHubFacts(now);
  return {
    name: profile.display_name,
    initials:
      (account.firstName.charAt(0) + account.lastName.charAt(0)).toUpperCase() ||
      profile.display_name.charAt(0).toUpperCase(),
    company: profile.company_name,
    trade: profile.trades[0]?.label ?? null,
    trades: profile.trades.map((trade) => trade.label),
    tradeCode: profile.trades[0]?.code ?? null,
    phone: null,
    city: profile.zone.city,
    gradeLevel: facts.level,
    avatarUrl: account.avatarUrl,
    logoUrl: null,
    email: account.email,
    status: "valide",
    verified: true,
    score: { percent: score.global_score, count: score.review_count },
    strength: profileStrength({
      hasAvatar: true,
      presentationLength: profile.presentation?.length ?? 0,
      photoCount: profile.photos.length,
      workTypeCount: profile.work_types.length,
      certificationCount: 0,
      verified: true,
    }),
    itemsLeft: 0,
    statuses: hubStatuses(facts, now),
    pageUrl: null,
    publicHidden: false,
    missing: [],
    referral: null,
    referrals: [],
    welcomeGift: null,
    business: {
      name: profile.company_name ?? profile.display_name,
      legalForm: null,
      siret: null,
      registryVerified: true,
      compliance: companyCompliance(facts.documents, {
        decennaleExempt: false,
        registryVerified: true,
        today: now,
      }),
    },
  };
}

/** Tableau de bord d'exemple : mêmes calculs que pour un vrai artisan, sur les exemples. */
export function exampleDashboard(firstName: string | null, now = new Date()): Dashboard {
  const inbox = exampleInboxItems(now);
  const rows = exampleChantierRows(now).map((c) => ({
    ...c,
    appointmentAt: c.appointment_at,
    startAt: c.start_at,
    particulierId: c.particulier_id,
  }));
  const appointments = upcomingAgenda(rows, now, 8).map(({ kind, at, row }) => ({
    kind,
    chantierId: row.chantier_id,
    startsAt: at,
    title: row.title,
    place: [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
    client: [row.client_first_name, row.client_last_name].filter(Boolean).join(" ") || null,
  }));
  const awaiting = requestsAwaitingAnswer(inbox, now);
  const revenue = monthToDateRevenue(examplePayments(now), now);
  return {
    firstName,
    suspended: false,
    radiated: null,
    urssafMissing: false,
    documentsToRenew: [],
    visibility: { visible: true, missing: [] },
    awaitingClients: clientsAwaitingQuote(rows),
    revenue: {
      cents: revenue.currentCents,
      trend: revenueTrend(revenue.currentCents, revenue.previousCents),
      previousMonth: revenue.previousMonth,
    },
    responseTime: { ...EXAMPLE_RESPONSE_STATS },
    appointments: appointments.slice(0, 4),
    requests: awaiting.slice(0, 3),
    facts: requestFacts(awaiting),
    clients: {},
    reviewsToAnswer: 1,
    todo: artisanTodo(
      {
        requests: awaiting.map((r) => ({
          id: r.request_id,
          expiresAt: r.expires_at,
          title: r.summary || r.trade_label,
          place: [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
        })),
        appointments: appointments.map((a) => ({ ...a, at: a.startsAt })),
        quotesToSend: [],
        documentsToRenew: [],
        urssafMissing: false,
        paymentsMissing: false,
        reviewsToAnswer: 0,
        welcomeGiftToChoose: false,
      },
      now,
    ),
    later: laterAppointments(
      appointments.map((a) => ({ ...a, at: a.startsAt })),
      now,
    ).slice(0, 4),
    activityInput: exampleActivityInput(now),
    quoteChantierId: EXAMPLE_IDS.chantierChauffeEau,
    examplesShown: false,
    renewals: [],
    bars: revenueBars(examplePayments(now), now),
    previousMonthCents: previousMonthCents(examplePayments(now), now),
    day: [],
    currentDayItemId: null,
    work: null,
    latestReview: null,
  };
}
