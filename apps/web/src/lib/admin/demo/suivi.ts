import {
  chantiersByStage,
  isTeam,
  parseChantierStage,
  parseProjectFilter,
  statusesOfStage,
  teamAllows,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { parsePage } from "../follow-up";
import { PAGE_SIZE } from "../page-size";
import { PEOPLE_FILTERS, parsePeopleFilter, type PeopleFilter } from "../people";
import { TICKET_FILTERS, parseTicketFilter, type TicketFilter } from "../tickets";
import type { AdminViews } from "../views";
import type { AdminSearch } from "../views/types";
import {
  demoReception,
  demoSuivi,
  type DemoPerson,
  type DemoProject,
  type DemoSuivi,
  type DemoTicket,
} from "./suivi-monde";
import type { AdminDemoViews } from "./types";
import { demoArtisans, demoAt, demoDay, demoNumber } from "./world";

/**
 * Vues de démonstration du groupe « suivi » de l'administration (ADR 0423) : recherche, boîte de
 * réception, demandes, chantiers et personnes, à la forme exacte des lectures de `views/suivi.ts`.
 * Le monde fictif vient de `suivi-monde.ts` ; ici, on le filtre, on le pagine et on le date comme
 * le font les fonctions de la base. Les montants suivent les droits du membre (ADR 0640).
 */

/** Instant, `ago` minutes avant maintenant. */
const at = (ago: number) => demoAt(-ago);

/** Recherche saisie (`?q=`), comme les lectures : espaces retirés, vide = aucune. */
const queryOf = (search: AdminSearch) => search.q?.trim() || null;

/** Comme `ilike '%q%'` de la base : l'un des champs contient la recherche, sans la casse. */
function matcher(query: string | null) {
  const needle = query?.toLowerCase() ?? null;
  return (...fields: (string | null | undefined)[]) =>
    needle === null || fields.some((field) => field?.toLowerCase().includes(needle));
}

/** Page demandée ; comme la base, une page au-delà de la dernière ne rend ni ligne ni total. */
function pageOf<T>(all: T[], page: number): { rows: T[]; total: number } {
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return { rows, total: rows.length > 0 ? all.length : 0 };
}

const count = <T>(all: readonly T[], keep: (item: T) => boolean) => all.filter(keep).length;

// ---------------------------------------------------------------------------
// Recherche globale
// ---------------------------------------------------------------------------

/** Mêmes groupes que `admin_search` : huit résultats au plus par groupe, les plus récents d'abord. */
function searchResults(query: string): AdminViews["recherche"]["results"] {
  const world = demoSuivi();
  const has = matcher(query);
  const digits = query.replace(/\s/g, "");
  const siret = /^\d{3,14}$/.test(digits);
  const chantiers = [...world.chantiers].sort((a, b) => a.createdAgo - b.createdAgo);
  return [
    ...world.people
      .filter((p) => has(p.name, p.email, p.phone))
      .slice(0, 8)
      .map((p) => ({ kind: "personne", id: p.id, label: p.name, detail: p.email, tag: p.role })),
    ...world.artisans
      .filter((a) => has(a.name) || (siret && a.siret.startsWith(digits)))
      .slice(0, 8)
      .map((a) => ({ kind: "artisan", id: a.id, label: a.name, detail: a.siret, tag: "valide" })),
    ...chantiers
      .filter((c) => has(c.title))
      .slice(0, 8)
      .map((c) => ({
        kind: "chantier",
        id: c.id,
        label: c.title,
        detail: c.project.city,
        tag: c.status,
      })),
    // Devis et factures : retrouvés par leur numéro, ils mènent au chantier.
    ...chantiers
      .flatMap((c) =>
        c.quotes.flatMap((q) =>
          q.numero && has(q.numero)
            ? [{ kind: "devis", id: c.id, label: q.numero, detail: c.title, tag: q.status }]
            : [],
        ),
      )
      .slice(0, 8),
    ...chantiers
      .flatMap((c) =>
        c.invoices
          .filter((invoice) => has(invoice.numero))
          .map((invoice) => ({
            kind: "facture",
            id: c.id,
            label: invoice.numero,
            detail: c.title,
            tag: invoice.kind,
          })),
      )
      .slice(0, 8),
  ];
}

// ---------------------------------------------------------------------------
// Boîte de réception
// ---------------------------------------------------------------------------

const REPORT_TYPES: readonly string[] = ["avis", "message", "expertise", "reserves"];

/** Files de la boîte de réception, comme `staff_ticket_matches` ; « moi » est le n° 1 de l'équipe. */
function inTicketFilter(filter: TicketFilter, ticket: DemoTicket): boolean {
  const open = ticket.status !== "resolu";
  switch (filter) {
    case "a_traiter":
      return open;
    case "en_retard":
      return open && ticket.dueIn < 0;
    case "mes_tickets":
      return open && ticket.handler?.n === 1;
    case "litiges":
      return open && ticket.type === "litige";
    case "signalements":
      return open && REPORT_TYPES.includes(ticket.type);
    case "messages":
      return open && (ticket.type === "contact" || ticket.type === "dossier_recherche");
    case "suppressions":
      return open && ticket.type === "suppression_compte";
    case "clos":
      return !open;
    case "tous":
      return true;
  }
}

function ticketsView(search: AdminSearch): AdminViews["tickets"] {
  const filter = parseTicketFilter(search.file);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const has = matcher(query);
  const found = demoSuivi()
    .tickets.filter((t) => has(t.subject, t.message, t.email, t.declarant, t.chantier?.title))
    // À traiter d'abord, l'échéance la plus proche en tête ; puis les clos, du plus récent.
    .sort((a, b) =>
      a.resolvedAgo === null || b.resolvedAgo === null
        ? Number(a.resolvedAgo !== null) - Number(b.resolvedAgo !== null) || a.dueIn - b.dueIn
        : a.resolvedAgo - b.resolvedAgo,
    );
  const { rows, total } = pageOf(
    found.filter((t) => inTicketFilter(filter, t)),
    page,
  );
  return {
    filters: TICKET_FILTERS,
    filter,
    query,
    page,
    total,
    counts: Object.fromEntries(
      TICKET_FILTERS.map((name) => [name, count(found, (t) => inTicketFilter(name, t))]),
    ),
    rows: rows.map((t) => ({
      ticket_id: t.id,
      type: t.type,
      subject: t.subject,
      notes: t.notes.length,
      // La base rend `null` pour ces trois colonnes quand elles sont vides (visiteur sans compte,
      // ticket sans chantier, ticket que personne n'a pris) ; leur type dit « texte » : on met ce
      // que l'écran afficherait.
      declarant: t.declarant ?? t.email,
      contact_email: t.email,
      chantier_title: t.chantier?.title ?? "",
      status: t.status,
      due_at: demoAt(t.dueIn),
      handler: t.handler?.name ?? fr.admin.tickets.nobody,
    })),
    reception: demoReception(),
  };
}

function ticketView(id: string | undefined): AdminViews["tickets-fiche"] {
  const n = demoNumber("f1", id);
  const t = n === null ? undefined : demoSuivi().tickets.find((ticket) => ticket.n === n);
  if (!t) return null;
  return {
    ticket: {
      id: t.id,
      type: t.type,
      status: t.status,
      subject: t.subject,
      message: t.message,
      contact_email: t.email,
      contact_phone: t.phone,
      category: t.category,
      due_at: demoAt(t.dueIn),
      resolved_at: t.resolvedAgo === null ? null : at(t.resolvedAgo),
      created_at: at(t.createdAgo),
      project_id: t.project?.id ?? null,
      chantier_id: t.chantier?.id ?? null,
      hasAccount: t.userId !== null,
      user_id: t.userId,
      mine: t.handler?.n === 1,
      junk: false,
    },
    project: t.project
      ? {
          description: t.project.job.description,
          ville_nom: t.project.city,
          trade: t.project.trade,
        }
      : null,
    review: t.review
      ? {
          id: t.review.id,
          artisan_id: t.review.chantier.artisan.id,
          author_name: t.review.chantier.client.name,
          score: t.review.score,
          comment: t.review.comment,
          status: t.review.status,
          moderation_reason: t.review.moderationReason,
        }
      : null,
    reported: t.reported
      ? {
          id: t.reported.id,
          body: t.reported.body,
          hidden: t.reported.hiddenReason !== null,
          moderation_reason: t.reported.hiddenReason,
        }
      : null,
    chantier: t.chantier ? { title: t.chantier.title, status: t.chantier.status } : null,
    declarant: t.declarant,
    declarantFirstName: t.userId ? (t.declarant?.split(" ")[0] ?? null) : null,
    handler: t.handler?.name ?? null,
    notes: t.notes.map((note) => ({
      id: note.id,
      body: note.body,
      author: note.author.name,
      created_at: at(note.ago),
    })),
    // Aucune photo jointe : rien à télécharger pendant la démonstration.
    // Lot 117 : aucun signalement dans les exemples.
    requestReport: null,
    selection: t.project ? selectionFor(t.project) : [],
    thread: t.thread.map((entry) => ({
      id: entry.id,
      fromStaff: entry.fromStaff,
      body: entry.body,
      photoUrl: null,
      createdAt: at(entry.ago),
    })),
  };
}

// ---------------------------------------------------------------------------
// Demandes
// ---------------------------------------------------------------------------

/** Demandes encore en attente de réponse, et minutes avant la prochaine échéance (sinon null). */
function pendingOf(project: DemoProject): { pending: number; next: number | null } {
  const waiting = project.requests.filter((r) => r.status === "envoyee" && r.expiresIn > 0);
  return {
    pending: waiting.length,
    next: waiting.length > 0 ? Math.min(...waiting.map((r) => r.expiresIn)) : null,
  };
}

/** « Expirent sous 12 h », comme `admin_projects`. */
const expiresSoon = (project: DemoProject) => {
  const { next } = pendingOf(project);
  return next !== null && next <= 12 * 60;
};

function requestsView(search: AdminSearch): AdminViews["demandes"] {
  const filter = parseProjectFilter(search.filtre);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const has = matcher(query);
  const found = demoSuivi()
    .projects.filter((p) =>
      has(
        p.trade,
        p.city,
        p.client?.name,
        p.client?.email,
        p.requests.map((r) => r.artisan.name).join(" "),
        p.job.description,
      ),
    )
    .sort((a, b) => a.createdAgo - b.createdAgo);
  const { rows, total } = pageOf(
    found.filter(
      (p) => filter === "toutes" || (filter === "expirent" ? expiresSoon(p) : p.stage === filter),
    ),
    page,
  );
  return {
    filter,
    query,
    page,
    total,
    counts: {
      toutes: found.length,
      non_envoyee: count(found, (p) => p.stage === "non_envoyee"),
      en_attente: count(found, (p) => p.stage === "en_attente"),
      expirent: count(found, expiresSoon),
      chantier: count(found, (p) => p.stage === "chantier"),
      sans_suite: count(found, (p) => p.stage === "sans_suite"),
    },
    rows: rows.map((p) => {
      const { pending, next } = pendingOf(p);
      return {
        project_id: p.id,
        metier: p.trade,
        ville: p.city,
        // Visiteur sans compte et demande sans échéance : `null` dans la base, dont le type dit
        // « texte » ; on met ce que l'écran afficherait.
        client: p.client?.name ?? fr.admin.followUp.visitor,
        demandes: p.requests.length,
        en_attente: pending,
        etape: p.stage,
        prochaine_echeance: next === null ? "" : demoAt(next),
        created_at: at(p.createdAgo),
      };
    }),
  };
}

/** Trois artisans du métier à proposer, comme `staff_project_selection`. */
function selectionFor(p: DemoProject) {
  const asked = new Set(p.requests.map((r) => r.artisan.id));
  return demoArtisans()
    .filter((a) => a.visible && !a.paused && a.tradeCodes.includes(p.tradeCode) && !asked.has(a.id))
    .sort((a, b) => Number(b.city === p.city) - Number(a.city === p.city) || a.n - b.n)
    .slice(0, 3)
    .map((a, k) => ({
      artisan_id: a.id,
      display_name: a.name,
      distance_km: a.city === p.city ? 2 + k : 8 + 3 * k,
      available_now: k < 2,
    }));
}

/** Fiche d'une demande sans réponse dans « À traiter ». */
function taskRequestView(id: string | undefined): AdminViews["a-traiter-demande"] {
  const n = demoNumber("b1", id);
  const p = n === null ? undefined : demoSuivi().projects.find((project) => project.n === n);
  if (!p) return null;
  return {
    description: p.job.description,
    city: p.city,
    waiting: pendingOf(p).pending,
    client: { name: p.client?.name ?? null, phone: p.client?.phone ?? null },
    selection: selectionFor(p),
  };
}

function requestView(id: string | undefined): AdminViews["demandes-fiche"] {
  const n = demoNumber("b1", id);
  const world = demoSuivi();
  const p = n === null ? undefined : world.projects.find((project) => project.n === n);
  if (!p) return null;
  return {
    project: {
      user_id: p.userId,
      description: p.job.description,
      created_at: at(p.createdAgo),
      analyzed_at: p.aiConfidence === null ? null : at(Math.max(0, p.createdAgo - 1)),
      ai_confidence: p.aiConfidence,
      trade: p.trade,
      lieu_type: p.job.lieu,
      surface: p.job.surface,
      adresse: p.address,
      code_postal: p.postalCode,
      ville_nom: p.city,
      date_mode: p.dateMode,
      date_souhaitee: p.dateInDays === null ? null : demoDay(p.dateInDays),
      urgence: p.urgent,
    },
    client: {
      name: p.client?.name ?? null,
      email: p.client?.email ?? null,
      phone: p.client?.phone ?? null,
    },
    message: p.requests.length > 0 ? p.message : null,
    requests: p.requests.map((r) => ({
      id: r.id,
      artisan_id: r.artisan.id,
      artisan: r.artisan.name,
      status: r.status,
      created_at: at(r.sentAgo),
      expires_at: demoAt(r.expiresIn),
      responded_at: r.respondedAgo === null ? null : at(r.respondedAgo),
      cancelled_at: r.cancelledAgo === null ? null : at(r.cancelledAgo),
      refusal_reason: r.refusalReason,
      refusal_detail: r.refusalDetail,
    })),
    chantiers: world.chantiers
      .filter((c) => c.project.n === p.n)
      .map((c) => ({ id: c.id, request_id: c.request.id, status: c.status, title: c.title })),
    tickets: world.tickets
      .filter((t) => t.project?.n === p.n)
      .sort((a, b) => b.createdAgo - a.createdAgo)
      .map((t) => ({ id: t.id, type: t.type, status: t.status, created_at: at(t.createdAgo) })),
    // Aucune photo : les vraies sont servies par des liens signés, il n'y a rien à télécharger ici.
    photos: [],
    rooms: p.job.rooms,
    works: p.job.works,
  };
}

// ---------------------------------------------------------------------------
// Chantiers
// ---------------------------------------------------------------------------

function chantiersView(search: AdminSearch, showMoney: boolean): AdminViews["chantiers"] {
  const stage = parseChantierStage(search.etape);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const has = matcher(query);
  const found = demoSuivi()
    .chantiers.filter((c) =>
      has(c.title, c.project.city, c.artisan.name, c.client.name, c.client.email),
    )
    .sort((a, b) => a.lastAgo - b.lastAgo);
  const statuses = stage ? statusesOfStage(stage) : null;
  const { rows, total } = pageOf(
    found.filter((c) => statuses === null || statuses.includes(c.status)),
    page,
  );
  const byStatus: Record<string, number> = {};
  for (const c of found) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
  return {
    stage,
    query,
    page,
    total,
    showMoney,
    byStage: chantiersByStage(byStatus),
    rows: rows.map((c) => ({
      chantier_id: c.id,
      title: c.title,
      ville: c.project.city,
      artisan_id: c.artisan.id,
      artisan: c.artisan.name,
      client: c.client.name,
      status: c.status,
      devis_ttc_cents: showMoney ? c.quoteCents : null,
      paye_cents: showMoney ? c.paidCents : null,
      derniere_activite: at(c.lastAgo),
    })),
  };
}

function chantierView(id: string | undefined, showMoney: boolean): AdminViews["chantiers-fiche"] {
  const n = demoNumber("e1", id);
  const world = demoSuivi();
  const c = n === null ? undefined : world.chantiers.find((chantier) => chantier.n === n);
  if (!c) return null;
  return {
    showMoney,
    chantier: {
      title: c.title,
      status: c.status,
      adresse: c.project.address,
      code_postal: c.project.postalCode,
      ville_nom: c.project.city,
      start_at: c.startIn === null ? null : demoAt(c.startIn),
      created_at: at(c.createdAgo),
      project_id: c.project.id,
      artisan_id: c.artisan.id,
      particulier_id: c.client.id,
      artisan: c.artisan.name,
    },
    client: { name: c.client.name, phone: c.client.phone, email: c.client.email },
    events: c.events.map((e) => ({
      id: e.id,
      event: e.event,
      actor_role: e.actor,
      created_at: at(e.ago),
    })),
    quotes: c.quotes.map((q) => ({
      id: q.id,
      numero: q.numero,
      version: q.version,
      status: q.status,
      sent_at: q.sentAgo === null ? null : at(q.sentAgo),
      verified_at: q.sentAgo === null ? null : at(q.sentAgo),
      signed_at: q.signedAgo === null ? null : at(q.signedAgo),
      total_ttc_cents: showMoney ? q.totalCents : null,
    })),
    amendments: [],
    payments: (showMoney ? c.payments : []).map((p) => ({
      id: p.id,
      kind: p.kind,
      amount_cents: p.amountCents,
      status: p.status,
      paid_at: p.paidAgo === null ? null : at(p.paidAgo),
      created_at: at(p.createdAgo),
    })),
    invoices: (showMoney ? c.invoices : []).map((invoice) => ({
      id: invoice.id,
      kind: invoice.kind,
      numero: invoice.numero,
      issued_on: at(invoice.issuedAgo).slice(0, 10),
      total_ttc_cents: invoice.totalCents,
    })),
    receptions: c.receptions.map((r) => ({
      id: r.id,
      numero: r.numero,
      status: r.status,
      with_reserves: r.withReserves,
      signed_at: r.signedAgo === null ? null : at(r.signedAgo),
    })),
    tickets: world.tickets
      .filter((t) => t.chantier?.n === c.n)
      .sort((a, b) => b.createdAgo - a.createdAgo)
      .map((t) => ({ id: t.id, type: t.type, status: t.status, created_at: at(t.createdAgo) })),
  };
}

// ---------------------------------------------------------------------------
// Personnes
// ---------------------------------------------------------------------------

/** Rôles d'un filtre, comme `admin_role_matches`. */
function inPeopleFilter(filter: PeopleFilter, person: DemoPerson): boolean {
  switch (filter) {
    case "particuliers":
      return person.role === "particulier";
    case "artisans":
      return person.role === "artisan" || person.role === "artisan_en_attente";
    case "equipe":
      return isTeam(person.role);
    case "tous":
      return true;
  }
}

function peopleView(search: AdminSearch): AdminViews["personnes"] {
  const filter = parsePeopleFilter(search.role);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const has = matcher(query);
  // Déjà triées de l'inscription la plus récente à la plus ancienne.
  const found = demoSuivi().people.filter((p) => has(p.name, p.email, p.phone));
  const { rows, total } = pageOf(
    found.filter((p) => inPeopleFilter(filter, p)),
    page,
  );
  return {
    filters: PEOPLE_FILTERS,
    filter,
    query,
    page,
    total,
    counts: Object.fromEntries(
      PEOPLE_FILTERS.map((name) => [name, count(found, (p) => inPeopleFilter(name, p))]),
    ),
    rows: rows.map((p) => ({
      user_id: p.id,
      name: p.name,
      email: p.email,
      role: p.role,
      created_at: at(p.createdAgo),
      // Jamais connecté : `null` dans la base, dont le type dit « texte » ; l'écran teste le vide.
      last_sign_in_at: p.lastSignInAgo === null ? "" : at(p.lastSignInAgo),
    })),
  };
}

/** Ce qu'un compte a fait : seuls les particuliers ont des demandes, des chantiers et des avis. */
function activityOf(world: DemoSuivi, person: DemoPerson) {
  const mine = <T extends { client: { id: string } | null }>(item: T) =>
    item.client?.id === person.id;
  return {
    projects: world.projects.filter(mine).sort((a, b) => a.createdAgo - b.createdAgo),
    chantiers: world.chantiers.filter(mine).sort((a, b) => a.createdAgo - b.createdAgo),
    tickets: world.tickets
      .filter((t) => t.userId === person.id)
      .sort((a, b) => a.createdAgo - b.createdAgo),
    reviews: world.reviews.filter((r) => r.chantier.client.id === person.id),
    ratings: world.ratings.filter((r) => r.chantier.client.id === person.id),
  };
}

function personView(id: string | undefined): AdminViews["personnes-fiche"] {
  const world = demoSuivi();
  // Particulier (`c1`), artisan (`a1`) ou membre de l'équipe ; tout autre compte est inconnu.
  const person = id === undefined ? undefined : world.people.find((p) => p.id === id);
  if (!person) return null;
  const { projects, chantiers, tickets, reviews, ratings } = activityOf(world, person);
  return {
    name: person.name,
    artisanId: person.artisanId,
    profile: {
      role: person.role,
      phone: person.phone,
      marketing_opt_in: person.marketingOptIn,
    },
    account: {
      email: person.email,
      created_at: at(person.createdAgo),
      last_sign_in_at: person.lastSignInAgo === null ? null : at(person.lastSignInAgo),
      email_confirmed: person.emailConfirmed,
      banned_until: person.bannedIn === null ? null : demoAt(person.bannedIn),
      erased_at: null,
    },
    projects: projects.map((p) => ({
      id: p.id,
      created_at: at(p.createdAgo),
      ville_nom: p.city,
      trade: p.trade,
    })),
    chantiers: chantiers.map((c) => ({ id: c.id, title: c.title, status: c.status })),
    tickets: tickets.map((t) => ({
      id: t.id,
      type: t.type,
      status: t.status,
      created_at: at(t.createdAgo),
      due_at: demoAt(t.dueIn),
    })),
    reviews: reviews.map((r) => ({
      id: r.id,
      score: r.score,
      created_at: at(r.ago),
      artisan: r.chantier.artisan.name,
    })),
    clientRatings: ratings.map((r) => ({
      id: r.id,
      welcome: r.welcome,
      clarity: r.clarity,
      payment: r.payment,
      comment: r.comment,
      created_at: at(r.ago),
      artisan: r.chantier.artisan.name,
    })),
  };
}

/** Vues de démonstration du groupe « suivi » de l'administration (ADR 0423). */
export const suiviDemo: AdminDemoViews = {
  recherche: ({ search }) => {
    const query = queryOf(search);
    return { query, results: query ? searchResults(query) : [] };
  },
  "a-traiter-demande": ({ id }) => taskRequestView(id),
  tickets: ({ search }) => ticketsView(search),
  "tickets-fiche": ({ id }) => ticketView(id),
  demandes: ({ search }) => requestsView(search),
  "demandes-fiche": ({ id }) => requestView(id),
  chantiers: ({ search }, access) => chantiersView(search, teamAllows(access, ["argent"])),
  "chantiers-fiche": ({ id }, access) => chantierView(id, teamAllows(access, ["argent"])),
  personnes: ({ search }) => peopleView(search),
  "personnes-fiche": ({ id }) => personView(id),
};
