import "server-only";
import {
  REQUEST_REPORT_REASONS,
  REQUEST_REPORT_STATUSES,
  buildTower,
  chantiersByStage,
  parseChantierStage,
  parseProjectFilter,
} from "@menao/core";
import { z } from "zod";
import {
  chantierCounts,
  getChantierDetail,
  getProjectDetail,
  listChantiers,
  listProjects,
  parsePage,
  projectCounts,
} from "../follow-up";
import { getLeadTargets } from "../lead-targets";
import { getActivity, getNewArtisans, getOverview, getTodo } from "../overview";
import { getPaceAlerts } from "../pace";
import {
  PEOPLE_FILTERS,
  getPersonDetail,
  listPeople,
  parsePeopleFilter,
  peopleCounts,
  searchEverything,
} from "../people";
import { getReception } from "../reception";
import { getSecretaryPilots, secretaryPilotsTotals } from "../secretary";
import {
  TICKET_FILTERS,
  getTicketDetail,
  listTickets,
  parseTicketFilter,
  ticketCounts,
} from "../tickets";
import { getControlTower } from "../control-tower";
import { towerSummary } from "../control-tower-text";
import type { AdminLoader, AdminSearch, AdminSpace } from "./types";

/**
 * Vues du groupe « suivi » de l'administration (navigation sans serveur, ADR 0419) : accueil,
 * recherche, boîte de réception, demandes, chantiers et personnes. Mêmes lectures que les
 * anciennes pages ; seul ce que l'écran affiche part au navigateur (pas d'argent pour le support,
 * ADR 0286). Une fiche introuvable vaut `null`.
 */

/** Recherche saisie (`?q=`), comme les pages : espaces retirés, vide = aucune. */
const queryOf = (search: AdminSearch) => search.q?.trim() || null;

/** Accueil (F-58, ADR 0045) : vue d'ensemble ; le pôle (`?pole=`) est lu par l'écran. */
async function loadHome({ supabase }: AdminSpace) {
  const [overview, activity, todo, newArtisans, leads, paceAlerts, tower] = await Promise.all([
    getOverview(supabase),
    getActivity(supabase),
    getTodo(supabase),
    getNewArtisans(supabase),
    // Artisans en manque de demandes (ADR 0282).
    getLeadTargets(supabase),
    // Conseillers deux semaines sous la moitié de leur objectif (ADR 0381).
    getPaceAlerts(supabase),
    // Tour de contrôle des demandes : résumé du mois (ADR 0422).
    getControlTower(supabase),
  ]);
  return {
    overview,
    activity,
    todo,
    newArtisans,
    leadAlerts: leads?.artisans.filter((a) => a.alerts.length > 0).length ?? 0,
    paceAlerts,
    tower: tower ? towerSummary(buildTower(tower)) : null,
  };
}

/** Recherche globale (F-52, ADR 0047) : la base ne rend que ce que le rôle peut voir. */
async function loadSearch({ supabase }: AdminSpace, search: AdminSearch) {
  const query = queryOf(search);
  const results = query ? await searchEverything(supabase, query) : [];
  return {
    query,
    results: results.map((r) => ({
      kind: r.kind,
      id: r.id,
      label: r.label,
      detail: r.detail,
      tag: r.tag,
    })),
  };
}

/** Boîte de réception (F-56, ADR 0049) : file, recherche, page ; horaires d'accueil. */
async function loadTickets({ supabase, role }: AdminSpace, search: AdminSearch) {
  const filter = parseTicketFilter(search.file);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const [{ rows, total }, counts, reception] = await Promise.all([
    listTickets(supabase, { filter, query, page }),
    ticketCounts(supabase, query),
    getReception(supabase),
  ]);
  return {
    filters: TICKET_FILTERS,
    filter,
    query,
    page,
    total,
    counts,
    rows: rows.map((row) => ({
      ticket_id: row.ticket_id,
      type: row.type,
      subject: row.subject,
      notes: row.notes,
      declarant: row.declarant,
      contact_email: row.contact_email,
      chantier_title: row.chantier_title,
      status: row.status,
      due_at: row.due_at,
      handler: row.handler,
    })),
    reception,
    // Horaires modifiables dans les Réglages (ADR 0284), par un admin.
    canEditReception: role === "admin",
  };
}

const staffRequestReportSchema = z.object({
  id: z.string(),
  request_id: z.string(),
  motif: z.enum(REQUEST_REPORT_REASONS),
  statut: z.enum(REQUEST_REPORT_STATUSES),
  auto: z.boolean(),
  detail: z.string().nullable(),
  messages: z.number(),
  appels: z.number(),
  premier_essai: z.string().nullable(),
  dernier_essai: z.string().nullable(),
  client_a_repondu: z.boolean().nullable(),
  artisan: z.string().nullable(),
  formule: z.string().nullable(),
  recoupements: z.array(z.string()),
  note: z.string().nullable(),
});

/** Signalement d'une demande lu pour la fiche du ticket (lot 117, ADR 0501). */
function parseStaffRequestReport(data: unknown) {
  const parsed = staffRequestReportSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Fiche d'un ticket (F-56, ADR 0049). Les liens vers les fiches réservées aux admins : pour eux. */
async function loadTicket({ supabase, role, userId }: AdminSpace, id: string | undefined) {
  if (!id) return null;
  const detail = await getTicketDetail(supabase, id);
  if (!detail) return null;
  const { ticket } = detail;
  const admin = role === "admin";
  const project = ticket.projects;
  const review = ticket.reviews;
  const reported = ticket.messages;
  // Lot 117 (ADR 0501) : signalement d'une demande, et nouvelle sélection quand plus aucun
  // artisan ne suit le projet.
  const [report, selection] = await Promise.all([
    ticket.type === "demande_signalee"
      ? supabase.rpc("staff_request_report", { p_ticket_id: ticket.id })
      : null,
    ticket.type === "demande_sans_reponse" && ticket.project_id && ticket.status !== "resolu"
      ? supabase.rpc("staff_project_selection", { p_project_id: ticket.project_id })
      : null,
  ]);
  return {
    admin,
    ticket: {
      id: ticket.id,
      type: ticket.type,
      status: ticket.status,
      subject: ticket.subject,
      message: ticket.message,
      contact_email: ticket.contact_email,
      contact_phone: ticket.contact_phone,
      category: ticket.category,
      due_at: ticket.due_at,
      resolved_at: ticket.resolved_at,
      created_at: ticket.created_at,
      project_id: ticket.project_id,
      chantier_id: admin ? ticket.chantier_id : null,
      /** Compte du déclarant (réponse dans son espace) ; sa fiche, pour un admin. */
      hasAccount: ticket.user_id !== null,
      user_id: admin ? ticket.user_id : null,
      mine: ticket.handled_by === userId,
      /** Message de la page Contact classé indésirable (démarchage, F-267). */
      junk: ticket.junk_at !== null,
    },
    project: project
      ? {
          description: project.description,
          ville_nom: project.ville_nom,
          trade: project.trades?.label ?? null,
        }
      : null,
    review: review
      ? {
          id: review.id,
          artisan_id: review.artisan_id,
          author_name: review.author_name,
          score: review.score,
          comment: review.comment,
          status: review.status,
          moderation_reason: review.moderation_reason,
        }
      : null,
    reported: reported
      ? {
          id: reported.id,
          body: reported.body,
          hidden: reported.hidden_at !== null,
          moderation_reason: reported.moderation_reason,
        }
      : null,
    chantier: ticket.chantiers
      ? { title: ticket.chantiers.title, status: ticket.chantiers.status }
      : null,
    requestReport: parseStaffRequestReport(report?.data ?? null),
    selection: (selection?.data ?? []).map((a) => ({
      artisan_id: a.artisan_id,
      display_name: a.display_name,
      distance_km: a.distance_km,
      available_now: a.available_now,
    })),
    declarant: detail.declarant,
    declarantFirstName: detail.declarantFirstName,
    handler: detail.handler,
    notes: detail.notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author,
      created_at: n.created_at,
    })),
    thread: detail.thread,
  };
}

/** Suivi des demandes (F-53, ADR 0046) : filtre, recherche, page. */
async function loadRequests({ supabase }: AdminSpace, search: AdminSearch) {
  const filter = parseProjectFilter(search.filtre);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const [{ rows, total }, counts] = await Promise.all([
    listProjects(supabase, { filter, query, page }),
    projectCounts(supabase, query),
  ]);
  return {
    filter,
    query,
    page,
    total,
    counts,
    rows: rows.map((row) => ({
      project_id: row.project_id,
      metier: row.metier,
      ville: row.ville,
      client: row.client,
      demandes: row.demandes,
      en_attente: row.en_attente,
      etape: row.etape,
      prochaine_echeance: row.prochaine_echeance,
      created_at: row.created_at,
    })),
  };
}

/** Fiche d'une demande (F-53, ADR 0046) : besoin, critères, photos, artisans, client. */
async function loadRequest({ supabase, role }: AdminSpace, id: string | undefined) {
  if (!id) return null;
  const detail = await getProjectDetail(supabase, id);
  if (!detail) return null;
  const { project: p, client, requests } = detail;
  return {
    // Support : consultation sans action (ADR 0286).
    readOnly: role === "support",
    project: {
      user_id: p.user_id,
      description: p.description,
      created_at: p.created_at,
      analyzed_at: p.analyzed_at,
      ai_confidence: p.ai_confidence,
      trade: p.trades?.label ?? null,
      lieu_type: p.lieu_type,
      surface: p.surface,
      adresse: p.adresse,
      code_postal: p.code_postal,
      ville_nom: p.ville_nom,
      date_mode: p.date_mode,
      date_souhaitee: p.date_souhaitee,
      urgence: p.urgence,
    },
    client: {
      name: client.name,
      email: client.email,
      // Téléphone du profil, sinon celui laissé avec une demande.
      phone: client.phone ?? requests.find((q) => q.contact_phone)?.contact_phone ?? null,
    },
    message: requests.find((q) => q.message)?.message ?? null,
    requests: requests.map((q) => ({
      id: q.id,
      artisan_id: q.artisan_id,
      artisan: q.artisans?.nom_commercial ?? q.artisans?.raison_sociale ?? null,
      status: q.status,
      created_at: q.created_at,
      expires_at: q.expires_at,
      responded_at: q.responded_at,
      cancelled_at: q.cancelled_at,
      refusal_reason: q.refusal_reason,
      refusal_detail: q.refusal_detail,
    })),
    chantiers: detail.chantiers,
    tickets: detail.tickets,
    photos: detail.photos,
    rooms: detail.rooms,
    works: detail.works,
  };
}

/** Suivi des chantiers (F-53, ADR 0046). Le support consulte sans voir l'argent (ADR 0286). */
async function loadChantiers({ supabase, role }: AdminSpace, search: AdminSearch) {
  const stage = parseChantierStage(search.etape);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const showMoney = role === "admin";
  const [{ rows, total }, byStatus] = await Promise.all([
    listChantiers(supabase, { stage, query, page }),
    chantierCounts(supabase, query),
  ]);
  return {
    stage,
    query,
    page,
    total,
    showMoney,
    byStage: chantiersByStage(byStatus),
    rows: rows.map((row) => ({
      chantier_id: row.chantier_id,
      title: row.title,
      ville: row.ville,
      artisan_id: row.artisan_id,
      artisan: row.artisan,
      client: row.client,
      status: row.status,
      devis_ttc_cents: showMoney ? row.devis_ttc_cents : null,
      paye_cents: showMoney ? row.paye_cents : null,
      derniere_activite: row.derniere_activite,
    })),
  };
}

/**
 * Fiche d'un chantier (F-53, ADR 0046) : historique, devis, paiements, documents. Le support
 * consulte sans montants : ni prix des devis, ni paiements, ni factures (ADR 0286).
 */
async function loadChantier({ supabase, role }: AdminSpace, id: string | undefined) {
  if (!id) return null;
  const detail = await getChantierDetail(supabase, id);
  if (!detail) return null;
  const readOnly = role === "support";
  const ch = detail.chantier;
  return {
    readOnly,
    chantier: {
      title: ch.title,
      status: ch.status,
      adresse: ch.adresse,
      code_postal: ch.code_postal,
      ville_nom: ch.ville_nom,
      start_at: ch.start_at,
      created_at: ch.created_at,
      project_id: ch.project_id,
      artisan_id: ch.artisan_id,
      particulier_id: ch.particulier_id,
      artisan: ch.artisans?.nom_commercial ?? ch.artisans?.raison_sociale ?? null,
    },
    client: detail.client,
    events: detail.events.map((e) => ({
      id: e.id,
      event: e.event,
      actor_role: e.actor_role,
      created_at: e.created_at,
    })),
    quotes: detail.quotes.map((q) => ({
      id: q.id,
      numero: q.numero,
      version: q.version,
      status: q.status,
      sent_at: q.sent_at,
      signed_at: q.signed_at,
      total_ttc_cents: readOnly ? null : q.total_ttc_cents,
    })),
    payments: readOnly ? [] : detail.payments,
    // Factures et PDF des devis : des montants, donc pas pour le support.
    invoices: readOnly ? [] : detail.invoices,
    receptions: detail.receptions,
    tickets: detail.tickets,
  };
}

/** Personnes (F-52, ADR 0047) : rôle, recherche, page ; invitation de l'équipe pour un admin. */
async function loadPeople({ supabase, role }: AdminSpace, search: AdminSearch) {
  const filter = parsePeopleFilter(search.role);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const [{ rows, total }, counts] = await Promise.all([
    listPeople(supabase, { filter, query, page }),
    peopleCounts(supabase, query),
  ]);
  return {
    filters: PEOPLE_FILTERS,
    filter,
    query,
    page,
    total,
    counts,
    // L'équipe se gère dans Réglages › Équipe MENAO (ADR 0284), par un admin.
    canInvite: role === "admin",
    rows: rows.map((row) => ({
      user_id: row.user_id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.created_at,
      last_sign_in_at: row.last_sign_in_at,
    })),
  };
}

/**
 * Fiche d'une personne (F-52, ADR 0047) : compte, demandes, chantiers, avis, tickets ; notes
 * laissées par les artisans sur un client (F-23).
 */
async function loadPerson({ supabase, role }: AdminSpace, id: string | undefined) {
  if (!id) return null;
  const person = await getPersonDetail(supabase, id);
  if (!person) return null;
  const { data: clientRatings } = await supabase
    .from("client_ratings")
    .select(
      "id, welcome, clarity, payment, comment, created_at, artisans(nom_commercial, raison_sociale)",
    )
    .eq("particulier_id", id)
    .order("created_at", { ascending: false });
  const { profile, account } = person;
  return {
    // Support : consultation sans action sur le compte (ADR 0286).
    readOnly: role === "support",
    name: person.name,
    artisanId: person.artisanId,
    profile: {
      role: profile.role,
      phone: profile.phone,
      marketing_opt_in: profile.marketing_opt_in,
    },
    account: {
      email: account.email,
      created_at: account.created_at,
      last_sign_in_at: account.last_sign_in_at,
      email_confirmed: account.email_confirmed_at !== null,
      banned_until: account.banned_until,
      erased_at: account.erased_at ?? null,
    },
    projects: person.projects.map((p) => ({
      id: p.id,
      created_at: p.created_at,
      ville_nom: p.ville_nom,
      trade: p.trades?.label ?? null,
    })),
    chantiers: person.chantiers.map((c) => ({ id: c.id, title: c.title, status: c.status })),
    tickets: person.tickets.map((x) => ({
      id: x.id,
      type: x.type,
      status: x.status,
      created_at: x.created_at,
      due_at: x.due_at,
    })),
    reviews: person.reviews.map((r) => ({
      id: r.id,
      score: r.score,
      created_at: r.created_at,
      artisan: r.artisans?.nom_commercial ?? r.artisans?.raison_sociale ?? null,
    })),
    clientRatings: (clientRatings ?? []).map((r) => ({
      id: r.id,
      welcome: r.welcome,
      clarity: r.clarity,
      payment: r.payment,
      comment: r.comment,
      created_at: r.created_at,
      artisan: r.artisans?.nom_commercial ?? r.artisans?.raison_sociale ?? null,
    })),
  };
}

/**
 * Pilotes de la secrétaire (F-278, ADR 0474) : par artisan, la ligne et des compteurs, sans aucune
 * donnée d'appelant. `pilots` null si la lecture échoue.
 */
async function loadSecretary({ supabase }: AdminSpace) {
  const pilots = await getSecretaryPilots(supabase);
  return { pilots, totals: secretaryPilotsTotals(pilots ?? []) };
}

/** Vues du groupe « suivi » de l'administration (navigation sans serveur, ADR 0419). */
export const suiviLoaders = {
  accueil: (space) => loadHome(space),
  recherche: (space, { search }) => loadSearch(space, search),
  tickets: (space, { search }) => loadTickets(space, search),
  "tickets-fiche": (space, { id }) => loadTicket(space, id),
  demandes: (space, { search }) => loadRequests(space, search),
  "demandes-fiche": (space, { id }) => loadRequest(space, id),
  chantiers: (space, { search }) => loadChantiers(space, search),
  "chantiers-fiche": (space, { id }) => loadChantier(space, id),
  personnes: (space, { search }) => loadPeople(space, search),
  "personnes-fiche": (space, { id }) => loadPerson(space, id),
  secretaire: (space) => loadSecretary(space),
} satisfies Record<string, AdminLoader>;
