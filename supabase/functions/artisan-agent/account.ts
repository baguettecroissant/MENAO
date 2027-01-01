// Espace de l'artisan vu par son assistante (F-422, ADR 0590) : la situation du jour, puis les
// lectures demandées par le modèle. Tout passe par la session de la personne : la base ne rend que ce
// qu'elle a le droit de voir (patron, chef d'équipe ou ouvrier).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDays,
  agendaItemsFrom,
  type HoursRange,
  minutesToTime,
  parisDateTime,
} from "../../../packages/core/src/agenda.ts";
import { parseReviewFacts } from "../../../packages/core/src/business-review.ts";
import {
  type CashFacts,
  cashForecast,
  cashInputError,
  cashNowCents,
  parseCashFacts,
} from "../../../packages/core/src/cash-forecast.ts";
import {
  FILL_DAYS,
  parseFillCandidates,
  planningFill,
} from "../../../packages/core/src/planning-fill.ts";
import {
  agentCashCosts,
  agentCashText,
  agentFillText,
  agentReviewText,
  agentSuppliersText,
} from "../../../packages/core/src/space-agent-business.ts";
import {
  compareSuppliers,
  parseSupplierLines,
} from "../../../packages/core/src/supplier-prices.ts";
import { monthBounds, monthFileText } from "../../../packages/core/src/month-file.ts";
import { parseHabitPage } from "../../../packages/core/src/assistant-habits.ts";
import { env } from "../_shared/env.ts";
import {
  type ArtisanNote,
  artisanNoteLines,
  matchArtisanNotes,
  parseArtisanNotes,
} from "../../../packages/core/src/artisan-notes.ts";
import { type AgentNote, parseAgentNotes } from "../../../packages/core/src/space-agent-memory.ts";
import { addressWithPlace, parisLocalToDate } from "../../../packages/core/src/appointment.ts";
import { type Letter, LETTER_COLUMNS, parseLetters } from "../../../packages/core/src/letters.ts";
import { parseMoneyOverview } from "../../../packages/core/src/money-overview.ts";
import { callTranscriptText, parseCallTurns } from "../../../packages/core/src/secretary-calls.ts";
import { agentEuros, agentQuoteText } from "../../../packages/core/src/agent-quote.ts";
import {
  agentDate,
  agentInstant,
  type AgentBook,
  type AgentChantier,
  emptyAgentBook,
} from "../../../packages/core/src/space-agent-actions.ts";
import {
  AGENT_AGENDA_DAYS,
  agentAgendaText,
  type AgentAgenda,
  agentCallOutcome,
  agentChantierLine,
  agentFlat,
  agentFreeSlots,
  agentMatches,
  type AgentSituation,
  agentQuery,
  agentSaid,
  agentSituationText,
} from "../../../packages/core/src/space-agent-context.ts";
import { agentCount, agentTenderList } from "../../../packages/core/src/space-agent-company.ts";
import {
  type AgentCall,
  type AgentRefKind,
  agentRefs,
  type AgentRefs,
} from "../../../packages/core/src/space-agent-tools.ts";
import { agentTeamText, memberName, parseTeamDays } from "../../../packages/core/src/team-day.ts";
import {
  agentWeatherText,
  parseWeatherDays,
  parseWeatherThreats,
} from "../../../packages/core/src/weather.ts";
import { parseChantierTeam, teamCan, type TeamPosition } from "../../../packages/core/src/team.ts";
import { type LibraryData, loadLibraryData } from "../plan-chat/library.ts";
import { priceReader, readCompany, readProfits, readTender, readTenders } from "./company.ts";
import {
  INVOICE_COLUMNS,
  invoiceLine,
  type Learned,
  moneyDesk,
  QUOTE_COLUMNS,
  quoteOf,
  readCredits,
  refreshWorkPrices,
} from "./money.ts";
import type { AgentThread } from "./session.ts";
import { type AskNote, noteRead } from "./note.ts";

type Row = Record<string, unknown>;
/** Marge de lecture des jours de travaux, pour compter « jour 2 sur 3 » (comme l'agenda du site). */
const WORK_MARGIN_MS = 120 * 86_400_000;
const PERIOD_MAX_DAYS = 35;
const SLOTS_MAX_DAYS = 60;
const EXPENSE_COLUMNS =
  "id, supplier_name, title, total_ht_cents, total_tva_cents, total_ttc_cents, issued_on, paid_on, due_on, chantier_id";

/** Texte sur une ligne, `null` s'il est vide : un client ne peut pas imiter une autre ligne. */
const s = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? agentFlat(value) : null;
const n = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const today = (now: Date) =>
  new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(now);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/;
/** Valeur sans vide, identifiant ni chemin de fichier ; montants en euros, dates dites. */
function tidy(value: unknown, key = ""): unknown {
  if (value === null || value === undefined || value === "" || value === false) return undefined;
  if (/(_path|^id|_id|^lat|^lon|photos|^liens)$/.test(key)) return undefined;
  if (typeof value === "string") {
    if (UUID.test(value)) return undefined;
    return /^\d{4}-\d{2}-\d{2}T/.test(value) ? agentInstant(value) : value;
  }
  if (typeof value === "number") return key.endsWith("_cents") ? agentEuros(value) : value;
  if (Array.isArray(value)) {
    const items = value.map((v) => tidy(v)).filter((v) => v !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value).flatMap(([k, v]) => {
      const clean = tidy(v, k);
      return clean === undefined ? [] : [[k.replace(/_cents$/, ""), clean]];
    });
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

export type AgentRead = {
  result: string;
  step: string | null;
  failed?: boolean;
  /** Ses propres devis, factures et dépenses : leurs montants peuvent resservir de prix. */
  own?: string;
  /** Ce qu'il a dicté lui-même. */
  dictated?: string;
};
export type AgentAccount = {
  book: AgentBook;
  refs: AgentRefs;
  /** Situation du jour, donnée au modèle avec la question. */
  situation: string;
  read(call: AgentCall): Promise<AgentRead>;
  titleOf(kind: AgentRefKind, id: string): string | null;
  /** Où aller pour un chantier : rue et commune. */
  addressOf(chantierId: string): string | null;
  /** Relit ce qu'un geste d'argent ou de réglage doit savoir, juste avant de le préparer. */
  ready(call: AgentCall): Promise<void>;
  /** Un geste vient d'être fait ou défait : ce qu'il a créé entre au carnet, son repère est rendu. */
  learn(action: Learned, made?: Row | null): Promise<string | null>;
};

export async function loadAccount(input: {
  /** Droits du serveur : pour la seule bibliothèque MENAO, commune à tous. */
  admin: SupabaseClient;
  asUser: SupabaseClient;
  userId: string;
  artisanId: string;
  position: TeamPosition;
  company: string | null;
  /** Rappels et choses retenues, lus avec le fil. */
  thread: Pick<AgentThread, "rappels" | "memoire">;
  now: Date;
  /** Note technique d'un devis (F-470). */
  askNote?: AskNote;
}): Promise<AgentAccount> {
  const { asUser, artisanId, position, now } = input;
  const can = (permission: Parameters<typeof teamCan>[1]) => teamCan(position, permission);
  const refs = agentRefs();
  const book = emptyAgentBook();
  const nothing = { data: null, error: null };
  const rows = (result: { data: unknown }) =>
    Array.isArray(result.data) ? (result.data as Row[]) : [];

  const from = today(now);
  const [
    account,
    profile,
    chantiers,
    appointments,
    inbox,
    conversations,
    quotes,
    money,
    clients,
    calls,
    hours,
    tenders,
    habits,
  ] = await Promise.all([
    asUser.rpc("my_assistant_context"),
    asUser.from("profiles").select("first_name").eq("user_id", input.userId).maybeSingle(),
    asUser.rpc("artisan_chantiers"),
    asUser
      .from("appointments")
      .select(
        "id, chantier_id, starts_at, duration_minutes, status, client_confirmation, reminder_sent_at",
      )
      .eq("status", "planifie")
      .order("starts_at"),
    can("requests") ? asUser.rpc("artisan_inbox") : nothing,
    asUser.rpc("my_conversations"),
    can("money") ? asUser.rpc("artisan_quotes") : nothing,
    can("money") ? asUser.rpc("my_money_overview") : nothing,
    can("money") ? asUser.rpc("artisan_clients") : nothing,
    can("secretary")
      ? asUser
          .from("secretary_calls")
          .select("id, caller_name, caller_phone, city, outcome, summary, started_at, done_at")
          .eq("artisan_id", artisanId)
          .is("done_at", null)
          .in("outcome", ["urgent", "rendez_vous", "message", "manque"])
          .order("started_at", { ascending: false })
          .limit(15)
      : nothing,
    can("agenda")
      ? asUser
          .from("artisan_hours")
          .select("weekday, start_time, end_time")
          .eq("artisan_id", artisanId)
      : nothing,
    can("money") ? readTenders(asUser) : [],
    position === "ouvrier" ? nothing : asUser.rpc("my_assistant_habits"),
  ]);
  const dossiers = new Map(tenders.map((t) => [t.id, t]));
  let shelf: Promise<LibraryData> | null = null;
  const library = () => (shelf ??= loadLibraryData(input.admin, asUser, artisanId, []));
  const priceOf = priceReader(library);
  const desk = moneyDesk({ asUser, artisanId, book, refs, library });

  // Carnet des choses connues : chantiers d'abord, le reste s'y rattache.
  const people = new Map(rows(clients).map((c) => [String(c.client_id), c]));
  const visits = new Map<string, Row>();
  for (const a of rows(appointments)) visits.set(String(a.chantier_id), a);
  const chantierRows = rows(chantiers);
  for (const c of chantierRows) {
    const id = String(c.chantier_id);
    const visit = visits.get(id);
    const at = s(visit?.starts_at) ?? s(c.appointment_at);
    const entry: AgentChantier = {
      id,
      title: s(c.title) ?? "Chantier",
      client: [s(c.client_first_name), s(c.client_last_name)].filter(Boolean).join(" ") || null,
      clientId: c.origin === "client" ? s(c.client_id) : null,
      origin: c.origin === "client" ? "client" : "menao",
      status: String(c.status),
      phone: s(people.get(String(c.client_id))?.phone),
      email: s(people.get(String(c.client_id))?.email),
      place: [s(c.code_postal), s(c.ville_nom)].filter(Boolean).join(" ") || null,
      address: s(c.adresse),
      visit: at
        ? { id: s(visit?.id), startsAt: at, minutes: n(visit?.duration_minutes) ?? 60 }
        : null,
    };
    book.chantiers.set(id, entry);
  }
  for (const r of rows(inbox)) {
    const id = String(r.request_id);
    book.demandes.set(id, {
      id,
      title: s(r.summary) ?? s(r.trade_label) ?? "Demande",
      client: s(r.client_first_name),
      status: String(r.status),
    });
  }
  for (const q of rows(quotes)) {
    const id = String(q.quote_id);
    book.devis.set(id, {
      id,
      chantierId: String(q.chantier_id),
      status: String(q.status),
      updatedAt: String(q.updated_at ?? ""),
    });
  }
  for (const c of rows(clients)) {
    if (c.archived !== true && c.origin !== "menao") {
      book.clients.set(String(c.client_id), {
        id: String(c.client_id),
        name: s(c.display_name) ?? "Client",
      });
    }
  }
  const register = (c: Row) =>
    book.appels.set(String(c.id), {
      caller: s(c.caller_name) ?? "Appelant inconnu",
      done: Boolean(c.done_at),
    });
  rows(calls).forEach(register);
  const overview = can("money") && money.data ? parseMoneyOverview(money.data) : null;
  book.impayes = (overview?.open ?? []).map((o) => ({
    chantierId: o.chantierId,
    tranche: o.kind,
    cents: o.amountCents,
    avenantId: o.amendmentId ?? null,
  }));
  for (const i of overview?.openInvoices ?? []) {
    book.factures.set(i.invoiceId, {
      id: i.invoiceId,
      numero: i.numero,
      kind: i.kind,
      client: i.client,
      totalTtcCents: i.amountCents,
      dueCents: i.amountCents,
      creditedCents: 0,
    });
  }
  for (const r of input.thread.rappels ?? [])
    book.rappels.set(String(r.id), { text: String(r.texte), at: String(r.le) });
  for (const note of parseAgentNotes(input.thread.memoire)) book.memoire.set(note.id, note);
  // Base pas encore à jour : aucune (F-510).
  for (const h of parseHabitPage(habits.data)?.habitudes ?? []) book.habitudes.set(h.id, h);
  for (const t of overview?.transfers ?? []) {
    book.virements.set(t.id, {
      id: t.id,
      chantierId: t.chantierId,
      client: t.client || (book.chantiers.get(t.chantierId)?.client ?? "un client"),
      cents: t.amountCents,
    });
  }
  /** Ce qu'elle a retenu d'un client ou d'un chantier. */
  // Son carnet « Mes notes » (F-481) ; une base pas encore à jour n'en rend aucune.
  const notebook = async (chantierId?: string): Promise<ArtisanNote[]> =>
    parseArtisanNotes(
      (await asUser.rpc("my_notes", chantierId ? { p_chantier_id: chantierId } : {})).data,
    );
  const noteLines = (notes: ArtisanNote[], max: number, link = true) =>
    artisanNoteLines(notes, { max, length: 600, when: agentInstant, link });
  const remembered = (match: (note: AgentNote) => boolean) =>
    [...book.memoire.values()]
      .filter(match)
      .map(
        (m) =>
          `- [${refs.ref("memoire", m.id)}] ${m.nom ? `${m.nom} : ` : ""}${agentFlat(m.texte)}`,
      );
  /** Dépense lue : elle peut alors se corriger. Rend sa ligne. */
  const expenseLine = (e: Row): string => {
    const id = String(e.id);
    book.depenses.set(id, {
      id,
      title: s(e.title) ?? "Dépense",
      supplier: s(e.supplier_name),
      htCents: n(e.total_ht_cents),
      tvaCents: n(e.total_tva_cents),
      issuedOn: String(e.issued_on),
      paidOn: s(e.paid_on),
    });
    const site = book.chantiers.get(String(e.chantier_id));
    return `- [${refs.ref("depense", id)}] ${[
      e.issued_on,
      [s(e.supplier_name), s(e.title)].filter(Boolean).join(", "),
      n(e.total_ttc_cents) === null
        ? "montant inconnu"
        : `${agentEuros(Number(e.total_ttc_cents))} TTC`,
      s(e.due_on) && !s(e.paid_on) ? `à payer avant le ${e.due_on}` : null,
      site?.title ?? "sans chantier",
    ]
      .filter(Boolean)
      .join(" | ")}`;
  };

  const workHours: HoursRange[] = rows(hours).map((h) => ({
    weekday: Number(h.weekday) as HoursRange["weekday"],
    start: String(h.start_time).slice(0, 5),
    end: String(h.end_time).slice(0, 5),
  }));

  /** Agenda d'une période (jours inclus) ; null si une lecture échoue. */
  async function agendaOf(first: string, last: string): Promise<AgentAgenda | null> {
    const start = parisLocalToDate(first, "00:00");
    const end = parisLocalToDate(addDays(last, 1), "00:00");
    const [slots, blocked, external, proposals, absences, taken] = await Promise.all([
      asUser
        .from("chantier_work_slots")
        .select("id, chantier_id, starts_at, ends_at")
        .eq("artisan_id", artisanId)
        .lt("starts_at", new Date(end.getTime() + WORK_MARGIN_MS).toISOString())
        .gt("ends_at", new Date(start.getTime() - WORK_MARGIN_MS).toISOString()),
      can("agenda")
        ? asUser
            .from("artisan_blocked_slots")
            .select("id, starts_at, ends_at, label, place, repeat_until, skipped_dates")
            .eq("artisan_id", artisanId)
            .lt("starts_at", end.toISOString())
            .or(`ends_at.gt.${start.toISOString()},repeat_until.gte.${first}`)
        : nothing,
      can("agenda")
        ? asUser
            .from("artisan_external_busy")
            .select("id, starts_at, ends_at")
            .eq("artisan_id", artisanId)
            .lt("starts_at", end.toISOString())
            .gt("ends_at", start.toISOString())
        : nothing,
      can("agenda")
        ? asUser
            .from("appointment_proposals")
            .select("id, request_id, slots")
            .eq("artisan_id", artisanId)
            .eq("status", "proposee")
        : nothing,
      can("agenda")
        ? asUser
            .from("artisan_absences")
            .select("id, starts_on, ends_on, label")
            .eq("artisan_id", artisanId)
            .lte("starts_on", last)
            .gte("ends_on", first)
        : nothing,
      can("secretary")
        ? asUser
            .from("secretary_messages")
            .select("blocked_slot_id, caller_name")
            .eq("artisan_id", artisanId)
            .not("blocked_slot_id", "is", null)
            .gte("appointment_at", start.toISOString())
            .lt("appointment_at", end.toISOString())
        : nothing,
    ]);
    if (chantiers.error || appointments.error || slots.error || blocked.error || external.error)
      return null;
    const callers = new Map(rows(taken).map((m) => [String(m.blocked_slot_id), s(m.caller_name)]));
    for (const b of rows(blocked)) {
      book.creneaux.set(String(b.id), {
        id: String(b.id),
        label: s(b.label),
        startsAt: String(b.starts_at),
        endsAt: String(b.ends_at),
        weekly: Boolean(b.repeat_until),
        caller: callers.get(String(b.id)) ?? null,
      });
    }
    const away = rows(absences).map((a) => ({
      id: String(a.id),
      startsOn: String(a.starts_on),
      endsOn: String(a.ends_on),
      label: s(a.label),
    }));
    for (const a of away) book.absences.set(a.id, a);
    return {
      items: agendaItemsFrom({
        chantiers: chantierRows.map((c) => {
          const id = String(c.chantier_id);
          const visit = visits.get(id);
          return {
            chantierId: id,
            status: String(c.status),
            title: s(c.title) ?? "Chantier",
            codePostal: s(c.code_postal),
            villeNom: s(c.ville_nom),
            appointmentAt: s(visit?.starts_at) ?? s(c.appointment_at),
            appointmentMinutes: n(visit?.duration_minutes),
            appointmentId: s(visit?.id),
            clientConfirmation: s(visit?.client_confirmation),
            reminderSentAt: s(visit?.reminder_sent_at),
            startAt: s(c.start_at),
          };
        }),
        blocked: rows(blocked).map((b) => ({
          id: String(b.id),
          startsAt: String(b.starts_at),
          endsAt: String(b.ends_at),
          label: s(b.label),
          place: s(b.place),
          repeatUntil: s(b.repeat_until),
          skippedDates: Array.isArray(b.skipped_dates) ? (b.skipped_dates as string[]) : null,
        })),
        external: rows(external).map((e) => ({
          id: String(e.id),
          startsAt: String(e.starts_at),
          endsAt: String(e.ends_at),
        })),
        workSlots: rows(slots).map((w) => ({
          id: String(w.id),
          chantierId: String(w.chantier_id),
          startsAt: String(w.starts_at),
          endsAt: String(w.ends_at),
        })),
        proposals: rows(proposals).map((p) => ({
          id: String(p.id),
          requestId: String(p.request_id),
          slots: (p.slots ?? []) as string[],
          title: book.demandes.get(String(p.request_id))?.title ?? null,
          place: null,
        })),
        from: start,
        to: end,
      }),
      hours: workHours,
      absences: away,
    };
  }

  const firstDays = await agendaOf(from, addDays(from, AGENT_AGENDA_DAYS - 1)).catch(() => null);
  const situation: AgentSituation = {
    now,
    position,
    firstName: s((profile.data as Row | null)?.first_name),
    company: input.company,
    account: account.data,
    requests: rows(inbox) as unknown as AgentSituation["requests"],
    conversations: rows(conversations) as unknown as AgentSituation["conversations"],
    quotes: rows(quotes) as unknown as AgentSituation["quotes"],
    money: overview,
    tenders: tenders.filter((t) => t.status === "en_cours"),
    calls: rows(calls) as unknown as AgentSituation["calls"],
    agenda: firstDays ?? { items: [], hours: workHours, absences: [] },
    agendaMissing: firstDays === null,
  };

  const chantierOf = (call: AgentCall) => {
    const id = refs.id("chantier", String(call.input.chantier));
    return id ? (book.chantiers.get(id) ?? null) : null;
  };
  const ownerOnly: AgentRead = {
    result: "Réservé au patron, ou pas encore disponible sur ce compte.",
    step: null,
    failed: true,
  };
  const unknown = (what: string): AgentRead => ({
    result: `${what} : repère inconnu. Reprends celui de la situation, ou cherche d'abord.`,
    step: null,
    failed: true,
  });

  /** Conversation, du plus ancien au plus récent. */
  async function talk(chantierId: string, limit: number): Promise<string[]> {
    const { data } = await asUser.rpc("chantier_messages", {
      p_chantier_id: chantierId,
      p_limit: limit,
    });
    return rows({ data })
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .flatMap((m) => {
        if (m.hidden === true) return [];
        const body =
          s(m.body) ??
          (Array.isArray(m.slots) && m.slots.length
            ? `créneaux proposés : ${(m.slots as string[]).map((x) => agentInstant(x)).join(" ; ")}`
            : `(${m.kind})`);
        return [
          `${agentInstant(String(m.created_at))}, ${m.mine ? "l'artisan" : (s(m.author_name) ?? "le client")} : ${body}`,
        ];
      });
  }

  async function read(call: AgentCall): Promise<AgentRead> {
    switch (call.tool) {
      case "voir_chantier": {
        const c = chantierOf(call);
        if (!c) return unknown("chantier");
        const [
          detail,
          days,
          notes,
          messages,
          quoteRows,
          paid,
          dictation,
          profits,
          team,
          amendments,
          bills,
          mine,
        ] = await Promise.all([
          asUser.rpc("artisan_chantier_detail", { p_chantier_id: c.id }),
          asUser
            .from("chantier_work_slots")
            .select("starts_at, ends_at")
            .eq("chantier_id", c.id)
            .order("starts_at")
            .limit(60),
          asUser
            .from("chantier_notes")
            .select("body, created_at")
            .eq("chantier_id", c.id)
            .order("created_at", { ascending: false })
            .limit(10),
          talk(c.id, 8),
          can("money")
            ? asUser
                .from("quotes")
                .select(
                  `${QUOTE_COLUMNS}, numero, version, total_ht_cents, total_ttc_cents, sent_at, signed_at, valid_until, client_message`,
                )
                .eq("chantier_id", c.id)
                .order("version", { ascending: false })
                .limit(2)
            : nothing,
          can("money")
            ? asUser
                .from("payments")
                .select("kind, status, amount_cents, paid_at, method")
                .eq("chantier_id", c.id)
            : nothing,
          can("money")
            ? asUser
                .from("quote_dictations")
                .select("transcript")
                .eq("chantier_id", c.id)
                .maybeSingle()
            : nothing,
          can("money") ? readProfits(asUser, c.id) : [],
          can("assignChantiers") ? asUser.rpc("chantier_team", { p_chantier_id: c.id }) : nothing,
          can("money")
            ? asUser
                .from("quote_amendments")
                .select("number, status, total_ttc_cents")
                .eq("chantier_id", c.id)
                .order("number")
            : nothing,
          can("money")
            ? asUser
                .from("invoices")
                .select(INVOICE_COLUMNS)
                .eq("chantier_id", c.id)
                .order("issued_on")
                .limit(30)
            : nothing,
          notebook(c.id),
        ]);
        if (detail.error || !detail.data) return unknown("chantier");
        await readCredits(asUser, book, rows(bills));
        const billLines = rows(bills).map((i) => invoiceLine(i, book, refs));
        const raw = detail.data as {
          client?: { phone?: unknown };
          appointment?: { starts_at?: unknown };
        };
        c.phone = s(raw.client?.phone) ?? c.phone;
        const crew = parseChantierTeam(team.data);
        for (const m of crew) {
          if (m.role === "chef") book.chefs.add(m.userId);
          book.equipe.set(
            m.userId,
            [m.firstName, m.lastName].filter(Boolean).join(" ") || "Membre sans nom",
          );
        }
        c.team = crew.filter((m) => m.assigned).map((m) => m.userId);
        const own = [...billLines];
        const aside = remembered(
          (m) => m.chantier_id === c.id || (m.client_id !== null && m.client_id === c.clientId),
        );
        const lines = rows(quoteRows).map((q, at) => {
          const quote = quoteOf(q);
          if (at === 0) own.push(agentQuoteText(quote));
          return [
            `Devis ${s(q.numero) ?? "sans numéro"} [${refs.ref("devis", String(q.id))}], ${agentSaid(q.status)}, ${agentEuros(Number(q.total_ht_cents))} HT, ${agentEuros(Number(q.total_ttc_cents))} TTC${s(q.sent_at) ? `, envoyé ${agentInstant(String(q.sent_at))}` : ""}${s(q.signed_at) ? `, signé ${agentInstant(String(q.signed_at))}` : ""}${q.status === "envoye" && s(q.valid_until) ? `, valable jusqu'au ${String(q.valid_until)}` : ""}${s(q.client_message) ? `, message du client : « ${s(q.client_message)} »` : ""}`,
            ...(at === 0 && quote.lines.length ? [agentQuoteText(quote)] : []),
          ].join("\n");
        });
        return {
          result: [
            agentChantierLine(c, refs, now),
            JSON.stringify(tidy(detail.data) ?? {}),
            lines.length ? lines.join("\n") : can("money") ? "Aucun devis." : null,
            rows(paid).length
              ? `Paiements : ${rows(paid)
                  .map(
                    (p) =>
                      `${agentSaid(p.kind)} ${agentEuros(Number(p.amount_cents))}, ${agentSaid(p.status)}${s(p.paid_at) ? ` ${agentInstant(String(p.paid_at))}` : ""}`,
                  )
                  .join(" ; ")}`
              : null,
            rows(amendments).length
              ? `Avenants : ${rows(amendments)
                  .map(
                    (a) =>
                      `n° ${a.number} ${a.status === "brouillon" ? "en préparation" : agentSaid(a.status)}, ${agentEuros(Number(a.total_ttc_cents))} TTC`,
                  )
                  .join(" ; ")}`
              : null,
            billLines.length ? `Factures :\n${billLines.join("\n")}` : null,
            profits[0] ? `Rentabilité : ${profits[0].text}.` : null,
            crew.length
              ? `Équipe : ${crew
                  .map(
                    (m) =>
                      `[${refs.ref("equipier", m.userId)}] ${book.equipe.get(m.userId)}, ${m.role === "chef" ? "chef d'équipe" : "ouvrier"}, ${m.assigned ? "sur ce chantier" : "pas sur ce chantier"}`,
                  )
                  .join(" ; ")}`
              : null,
            rows(days).length
              ? `Jours de travaux : ${rows(days)
                  .map((d) => agentInstant(String(d.starts_at)))
                  .join(" ; ")}`
              : null,
            rows(notes).length
              ? `Notes d'équipe :\n${rows(notes)
                  .map((x) => `- ${s(x.body) ?? ""}`)
                  .join("\n")}`
              : null,
            mine.length ? `Ses notes de carnet :\n${noteLines(mine, 12, false).join("\n")}` : null,
            s((dictation.data as Row | null)?.transcript)
              ? `Dictée du devis gardée : « ${s((dictation.data as Row | null)?.transcript)} »`
              : null,
            aside.length ? `Ce que tu as retenu :\n${aside.join("\n")}` : null,
            messages.length ? `Derniers messages :\n${messages.join("\n")}` : "Aucun message.",
          ]
            .filter(Boolean)
            .join("\n"),
          step: c.client ?? c.title,
          own: own.join("\n"),
          dictated: s((dictation.data as Row | null)?.transcript) ?? "",
        };
      }

      case "voir_note_technique": {
        const c = chantierOf(call);
        if (!c) return unknown("chantier");
        return {
          result: noteRead((await input.askNote?.(c.id)) ?? null),
          step: c.client ?? c.title,
        };
      }
      case "voir_notes": {
        const query = s(call.input.texte)?.slice(0, 80) ?? null;
        const all = await notebook();
        const found = query ? matchArtisanNotes(all, agentQuery(query)) : all;
        return {
          result:
            [
              ...noteLines(found, 25),
              found.length > 25 ? `… et ${found.length - 25} autres : cherche avec un mot` : null,
            ]
              .filter(Boolean)
              .join("\n") || (query ? "Aucune note avec ces mots." : "Son carnet est vide."),
          step: query,
          failed: query !== null && found.length === 0,
        };
      }

      case "voir_courriers": {
        const known = await letters();
        if (!known)
          return { result: "courriers illisibles pour le moment", step: null, failed: true };
        const id = call.input.courrier ? refs.id("courrier", String(call.input.courrier)) : null;
        const one = id ? known.find((l) => l.id === id) : undefined;
        if (call.input.courrier && !one) return unknown("courrier");
        return {
          result: one
            ? [
                `Courrier [${refs.ref("courrier", one.id)}] à ${one.recipient}, daté du ${agentDate(one.dated)}`,
                `Adresse : ${one.address.join(", ") || "manquante"}`,
                `Objet : ${one.subject}`,
                "",
                one.body,
              ].join("\n")
            : known
                .slice(0, 25)
                .map(
                  (l) =>
                    `- [${refs.ref("courrier", l.id)}] ${agentDate(l.dated)}, à ${l.recipient} : ${l.subject}`,
                )
                .join("\n") || "Aucun courrier écrit pour le moment.",
          step: one?.recipient ?? null,
        };
      }

      case "voir_demande": {
        const id = refs.id("demande", String(call.input.demande));
        const known = id ? book.demandes.get(id) : null;
        if (!id || !known) return unknown("demande");
        const { data } = await asUser.rpc("artisan_request_detail", { p_request_id: id });
        return data
          ? { result: JSON.stringify(tidy(data) ?? {}), step: known.client ?? known.title }
          : unknown("demande");
      }

      case "lire_messages": {
        const c = chantierOf(call);
        if (!c) return unknown("chantier");
        const messages = await talk(c.id, 40);
        return { result: messages.join("\n") || "Aucun message.", step: c.client ?? c.title };
      }

      case "chercher": {
        const query = agentQuery(String(call.input.texte)).slice(0, 80);
        const [messages, invoices, past, expenses, notes] = await Promise.all([
          query.length >= 2
            ? asUser.rpc("search_my_messages", { p_query: query, p_limit: 10 })
            : nothing,
          can("money")
            ? asUser
                .from("invoices")
                .select(INVOICE_COLUMNS)
                .eq("artisan_id", artisanId)
                .order("issued_on", { ascending: false })
                .limit(300)
            : nothing,
          can("secretary")
            ? asUser
                .from("secretary_calls")
                .select(
                  "id, caller_name, caller_phone, city, outcome, summary, started_at, done_at",
                )
                .eq("artisan_id", artisanId)
                .order("started_at", { ascending: false })
                .limit(200)
            : nothing,
          can("money")
            ? asUser
                .from("expenses")
                .select(EXPENSE_COLUMNS)
                .eq("artisan_id", artisanId)
                .order("issued_on", { ascending: false })
                .limit(500)
            : nothing,
          notebook(),
        ]);
        const sites = agentMatches([...book.chantiers.values()], query, (c) => [
          c.title,
          c.client,
          c.place,
          c.phone,
        ]);
        const folk = agentMatches(rows(clients), query, (c) => [
          s(c.display_name),
          s(c.company_name),
          s(c.phone),
          s(c.email),
          s(c.ville_nom),
          s(c.adresse),
        ]);
        const asks = agentMatches([...book.demandes.values()], query, (d) => [d.title, d.client]);
        const bills = agentMatches(rows(invoices), query, (i) => [
          s(i.numero),
          book.chantiers.get(String(i.chantier_id))?.client,
          book.chantiers.get(String(i.chantier_id))?.title,
          book.clients.get(String(i.client_id))?.name,
        ]).slice(0, 10);
        await readCredits(asUser, book, bills);
        const billLines = bills.map((i) => invoiceLine(i, book, refs));
        const rang = agentMatches(rows(past), query, (c) => [
          s(c.caller_name),
          s(c.caller_phone),
          s(c.city),
          s(c.summary),
        ]);
        rang.forEach(register);
        const spent = agentMatches(rows(expenses), query, (e) => [
          s(e.supplier_name),
          s(e.title),
          book.chantiers.get(String(e.chantier_id))?.title,
          book.chantiers.get(String(e.chantier_id))?.client,
        ]);
        const offers = agentMatches(tenders, query, (t) => [t.name, t.client]);
        const parts = [
          ["Chantiers", sites.slice(0, 12).map((c) => agentChantierLine(c, refs, now))],
          [
            "Clients du carnet",
            folk
              .slice(0, 10)
              .map(
                (c) =>
                  `- ${book.clients.has(String(c.client_id)) ? `[${refs.ref("client", String(c.client_id))}] ` : "(rangé) "}${[s(c.display_name), s(c.phone), s(c.email), s(c.ville_nom), agentCount(Number(c.chantiers), "chantier")].filter(Boolean).join(" | ")}`,
              ),
          ],
          [
            "Demandes",
            asks
              .slice(0, 8)
              .map(
                (d) =>
                  `- [${refs.ref("demande", d.id)}] ${d.title} | ${d.client ?? ""} | ${agentSaid(d.status)}`,
              ),
          ],
          ["Factures", billLines],
          [
            `Dépenses, ${agentEuros(spent.reduce((sum, e) => sum + (n(e.total_ttc_cents) ?? 0), 0))} TTC en tout`,
            spent.slice(0, 10).map(expenseLine),
          ],
          [
            "Ce que tu as retenu",
            remembered(
              (m) =>
                agentMatches([m.texte, m.nom], query, (x) => [x]).length > 0 ||
                sites.some((c) => c.id === m.chantier_id) ||
                folk.some((c) => String(c.client_id) === m.client_id),
            ).slice(0, 10),
          ],
          ["Ses notes de carnet", noteLines(matchArtisanNotes(notes, query), 8)],
          ["Appels d'offres", agentTenderList(offers.slice(0, 8), refs, now)],
          [
            "Appels",
            rang
              .slice(0, 6)
              .map(
                (c) =>
                  `- [${refs.ref("appel", String(c.id))}] ${s(c.caller_name) ?? "Inconnu"} | ${s(c.caller_phone) ?? ""} | ${agentInstant(String(c.started_at))} | ${s(c.summary) ?? ""}`,
              ),
          ],
          [
            "Messages",
            rows(messages).map(
              (m) =>
                `- [${refs.ref("chantier", String(m.chantier_id))}] ${agentInstant(String(m.created_at))}, ${m.mine ? "l'artisan" : (s(m.other_name) ?? "le client")} : ${(s(m.body) ?? "").slice(0, 200)}`,
            ),
          ],
        ] as const;
        const found = parts.filter(([, list]) => list.length > 0);
        return {
          result:
            found.map(([title, list]) => `${title}\n${list.join("\n")}`).join("\n") ||
            "Rien trouvé.",
          step: query,
          own: billLines.join("\n"),
          failed: found.length === 0,
        };
      }

      case "voir_agenda": {
        const first = agentDate(call.input.du);
        const last = agentDate(call.input.au);
        if (!first || !last || last < first) {
          return { result: "du et au : jours attendus, AAAA-MM-JJ", step: null, failed: true };
        }
        const end =
          last > addDays(first, PERIOD_MAX_DAYS - 1) ? addDays(first, PERIOD_MAX_DAYS - 1) : last;
        const agenda = await agendaOf(first, end);
        return agenda
          ? {
              result: agentAgendaText({ from: first, to: end, now, agenda, book, refs }),
              step: null,
            }
          : { result: "agenda illisible pour le moment", step: null, failed: true };
      }

      case "trouver_creneaux": {
        const first = agentDate(call.input.du) ?? from;
        const start = first < from ? from : first;
        const wanted = agentDate(call.input.au) ?? addDays(start, 21);
        const end =
          wanted > addDays(start, SLOTS_MAX_DAYS) ? addDays(start, SLOTS_MAX_DAYS) : wanted;
        const agenda = await agendaOf(start, end);
        if (!agenda) return { result: "agenda illisible pour le moment", step: null, failed: true };
        const minutes = Math.min(Math.max(n(call.input.duree_min) ?? 60, 15), 480);
        const moment =
          call.input.moment === "matin" || call.input.moment === "apres_midi"
            ? call.input.moment
            : null;
        const slots = agentFreeSlots({
          from: start,
          to: end,
          now,
          agenda,
          minutes,
          moment,
          count: Math.min(Math.max(Math.round(n(call.input.nombre) ?? 3), 1), 10),
        });
        const said = slots.map((at) => {
          const day = today(at);
          const clock = new Intl.DateTimeFormat("fr-FR", {
            timeZone: "Europe/Paris",
            hour: "2-digit",
            minute: "2-digit",
          }).format(at);
          return `- ${day} ${clock} (${agentInstant(at.toISOString())})`;
        });
        return {
          result: said.length
            ? `Libres pour ${minutes} minutes :\n${said.join("\n")}${workHours.length ? "" : "\nHoraires de travail pas réglés : du lundi au vendredi, 8 h à 12 h et 13 h 30 à 17 h 30, supposés."}`
            : `Aucun moment libre de ${minutes} minutes entre ${start} et ${end} dans ses horaires.`,
          step: null,
          failed: said.length === 0,
        };
      }

      case "voir_argent": {
        if (typeof call.input.mois === "string" && call.input.mois) {
          const month = monthBounds(call.input.mois, from);
          if (!month)
            return { result: "mois : AAAA-MM, pas un mois à venir", step: null, failed: true };
          const within = (table: "invoices" | "expenses", columns: string) =>
            asUser
              .from(table)
              .select(columns)
              .eq("artisan_id", artisanId)
              .gte("issued_on", month.from)
              .lte("issued_on", month.to)
              .order("issued_on")
              .limit(1000);
          const [bills, spent] = await Promise.all([
            within("invoices", "kind, total_ht_cents, total_tva_cents, total_ttc_cents"),
            within("expenses", `${EXPENSE_COLUMNS}, document_path`),
          ]);
          if (bills.error || spent.error) {
            return { result: "mois illisible pour le moment", step: null, failed: true };
          }
          const cents = (value: unknown) => n(value) ?? 0;
          const result = monthFileText(
            month.label,
            rows(bills).map((i) => ({
              kind: String(i.kind),
              total_ht_cents: cents(i.total_ht_cents),
              total_tva_cents: cents(i.total_tva_cents),
              total_ttc_cents: cents(i.total_ttc_cents),
            })),
            rows(spent).map((e) => {
              // Lue : elle peut se corriger dans la foulée.
              expenseLine(e);
              return {
                titre: s(e.title) ?? "Dépense",
                fournisseur: s(e.supplier_name),
                le: String(e.issued_on),
                ht: cents(e.total_ht_cents),
                tva: cents(e.total_tva_cents),
                ttc: cents(e.total_ttc_cents),
                piece: Boolean(e.document_path),
              };
            }),
          );
          return { own: result, result, step: month.label };
        }
        const [invoices, expenses, profits] = await Promise.all([
          asUser
            .from("invoices")
            .select(INVOICE_COLUMNS)
            .eq("artisan_id", artisanId)
            .order("issued_on", { ascending: false })
            .limit(12),
          asUser
            .from("expenses")
            .select(EXPENSE_COLUMNS)
            .eq("artisan_id", artisanId)
            .order("issued_on", { ascending: false })
            .limit(12),
          readProfits(asUser, null),
        ]);
        if (!overview)
          return { result: "argent illisible pour le moment", step: null, failed: true };
        const month = (label: string, m: typeof overview.current) =>
          `${label} (${m.month}) : ${m.signedQuotes} devis ${m.signedQuotes > 1 ? "signés" : "signé"} pour ${agentEuros(m.signedCents)} TTC, ${agentEuros(m.collectedCents)} encaissés, ${agentEuros(m.expensesCents)} de dépenses, ${agentCount(m.invoices, "facture")}.`;
        const due = [...overview.open, ...overview.openInvoices].reduce(
          (sum, i) => sum + i.amountCents,
          0,
        );
        const site = (id: unknown) => book.chantiers.get(String(id));
        await readCredits(asUser, book, rows(invoices));
        const billLines = rows(invoices).map((i) => invoiceLine(i, book, refs));
        const spent = rows(expenses).map(expenseLine);
        return {
          own: [...billLines, ...spent].join("\n"),
          result: [
            month("Ce mois-ci", overview.current),
            month("Mois dernier", overview.previous),
            `À encaisser au total : ${agentEuros(due)} (détail dans la situation).`,
            overview.transfers.length
              ? `Virements annoncés par des clients, à vérifier : ${overview.transfers.map((x) => `[${refs.ref("virement", x.id)}] ${x.client} ${agentEuros(x.amountCents)}`).join(" ; ")}`
              : null,
            overview.retentions.length
              ? `Retenues de garantie en cours : ${overview.retentions.length}.`
              : null,
            `Dernières factures :\n${billLines.join("\n") || "aucune"}`,
            `Dernières dépenses :\n${spent.join("\n") || "aucune"}`,
            profits.length
              ? `Rentabilité des derniers chantiers :\n${profits
                  .slice(0, 8)
                  .map((p) => {
                    const c = site(p.chantierId);
                    return `- ${c ? `[${refs.ref("chantier", c.id)}] ${c.title} | ${c.client ?? ""} | ` : ""}${p.text}`;
                  })
                  .join("\n")}`
              : null,
          ]
            .filter(Boolean)
            .join("\n"),
          step: null,
        };
      }

      case "voir_tresorerie": {
        const load = async () => parseCashFacts((await asUser.rpc("my_cash_facts")).data);
        let facts: CashFacts | null = await load();
        if (!facts) return ownerOnly;
        const { solde, charges } = call.input;
        const given = Array.isArray(charges) && charges.length > 0;
        const balance = n(solde) === null ? null : Math.round((n(solde) ?? 0) * 100);
        let noted = "";
        if (facts.included && (balance !== null || given)) {
          const next = agentCashCosts(facts.costs, charges);
          if ("error" in next) return { result: next.error, step: null, failed: true };
          // Sans nouveau solde : ce qui doit être sur le compte aujourd'hui, charges tombées comprises.
          const kept = balance ?? cashNowCents(facts, from);
          if (kept === null) {
            return {
              result:
                "Charges comprises, mais il manque le solde : demande-lui combien il a sur son compte aujourd'hui, puis redonne le solde et les charges ensemble.",
              step: null,
              failed: true,
            };
          }
          const wrong = cashInputError(kept, next.costs);
          if (wrong) {
            return {
              result: `${wrong} : valeur impossible, redemande-la`,
              step: null,
              failed: true,
            };
          }
          const { error } = await asUser.rpc("save_my_cash", {
            p_balance_cents: kept,
            p_costs: next.costs.map((c) => ({
              libelle: c.label,
              montant_cents: c.cents,
              rythme: c.rhythm,
              le: c.on,
            })),
          });
          if (error) return { result: "solde et charges pas gardés", step: null, failed: true };
          noted = "Ce qu'il vient de dire est gardé.\n";
          facts = (await load()) ?? facts;
        }
        return {
          result: noted + agentCashText(facts, cashForecast(facts, from)),
          step: null,
        };
      }

      case "voir_rentabilite": {
        const c = call.input.chantier ? chantierOf(call) : null;
        if (call.input.chantier && !c) return unknown("chantier");
        const { data } = await asUser.rpc("my_review_facts", c ? { p_chantier_id: c.id } : {});
        const facts = parseReviewFacts(data);
        if (!facts) return ownerOnly;
        return {
          result: agentReviewText(facts, (id) => refs.ref("chantier", id), c !== null),
          step: null,
        };
      }

      case "comparer_achats": {
        const { data } = await asUser.rpc("my_supplier_lines");
        if (!data) return ownerOnly;
        return {
          result: agentSuppliersText(
            compareSuppliers(parseSupplierLines(data)),
            s(call.input.texte),
          ),
          step: null,
        };
      }

      case "remplir_agenda": {
        const [{ data }, agenda] = await Promise.all([
          asUser.rpc("my_fill_facts"),
          agendaOf(from, addDays(from, FILL_DAYS + 7)),
        ]);
        if (!data) return ownerOnly;
        if (!agenda) return { result: "agenda illisible pour le moment", step: null, failed: true };
        const facts = data as Row;
        return {
          result: agentFillText(
            planningFill({
              ...agenda,
              toPlan: parseFillCandidates(facts.a_planifier),
              quotes: parseFillCandidates(facts.devis),
              now,
            }),
            (id) => refs.ref("chantier", id),
          ),
          step: null,
        };
      }

      case "voir_equipe": {
        const asked = s(call.input.du);
        const { data } = await asUser.rpc("my_team_days", {
          p_from: asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : from,
          p_days: Math.min(7, Math.max(1, Math.round(n(call.input.jours) ?? 2))),
        });
        const days = parseTeamDays(data);
        if (!days) return { result: "équipe illisible pour le moment", step: null, failed: true };
        for (const m of days.flatMap((d) => d.members)) {
          if (!m.me) book.equipe.set(m.userId, memberName(m));
          if (m.role === "chef") book.chefs.add(m.userId);
          for (const i of m.instructions) {
            book.consignes.set(i.id, {
              text: i.text,
              name: memberName(m),
              done: i.doneAt !== null,
            });
          }
        }
        return { result: agentTeamText(days, from, (kind, id) => refs.ref(kind, id)), step: null };
      }

      case "voir_meteo": {
        const c = call.input.chantier ? chantierOf(call) : null;
        if (call.input.chantier && !c) return unknown("chantier");
        const [days, threats] = await Promise.all([
          asUser.rpc("my_weather", c ? { p_chantier_id: c.id } : {}),
          asUser.rpc("my_weather_threats"),
        ]);
        return {
          result: agentWeatherText(
            parseWeatherDays(days.data),
            parseWeatherThreats(threats.data).filter((t) => !c || t.chantierId === c.id),
            from,
          ),
          step: null,
        };
      }

      case "voir_appels": {
        const ref = s(call.input.appel);
        const base = asUser
          .from("secretary_calls")
          .select(
            "id, caller_name, caller_phone, city, outcome, summary, details, transcript, started_at, duration_s, done_at",
          )
          .eq("artisan_id", artisanId);
        if (ref) {
          const id = refs.id("appel", ref);
          if (!id) return unknown("appel");
          const { data } = await base.eq("id", id).maybeSingle();
          const c = data as Row | null;
          if (!c) return unknown("appel");
          register(c);
          return {
            result: `${JSON.stringify(tidy({ ...c, transcript: null }) ?? {})}\nConversation :\n${callTranscriptText(parseCallTurns(c.transcript), 12_000) || "pas de texte"}`,
            step: s(c.caller_name),
          };
        }
        const { data } = await base.order("started_at", { ascending: false }).limit(20);
        rows({ data }).forEach(register);
        return {
          result:
            rows({ data })
              .map(
                (c) =>
                  `- [${refs.ref("appel", String(c.id))}] ${agentInstant(String(c.started_at))} | ${s(c.caller_name) ?? "Inconnu"} | ${s(c.caller_phone) ?? "numéro masqué"} | ${agentCallOutcome(String(c.outcome))} | ${c.done_at ? "traité" : "à traiter"} | ${s(c.summary) ?? ""}`,
              )
              .join("\n") || "Aucun appel.",
          step: null,
        };
      }

      case "voir_avis": {
        const { data } = await asUser
          .from("reviews")
          .select("id, author_name, score, comment, reply, created_at, chantier_id")
          .eq("artisan_id", artisanId)
          .eq("status", "publie")
          .order("created_at", { ascending: false })
          .limit(15);
        for (const r of rows({ data })) {
          book.avis.set(String(r.id), {
            author: s(r.author_name) ?? "un client",
            replied: Boolean(s(r.reply)),
          });
        }
        return {
          result:
            rows({ data })
              .map(
                (r) =>
                  `- [${refs.ref("avis", String(r.id))}] ${s(r.author_name) ?? "Client"} | ${r.score} sur 100 | ${agentInstant(String(r.created_at))} | « ${s(r.comment) ?? ""} » | ${s(r.reply) ? `réponse : « ${s(r.reply)} »` : "sans réponse"}`,
              )
              .join("\n") || "Aucun avis publié.",
          step: null,
        };
      }

      case "voir_appels_offres": {
        const ref = s(call.input.appel_offres);
        if (!ref) {
          return {
            result: agentTenderList(tenders, refs, now).join("\n") || "Aucun appel d'offres.",
            step: null,
          };
        }
        const id = refs.id("appel_offres", ref);
        const tender = id ? dossiers.get(id) : null;
        if (!tender) return unknown("appel_offres");
        const query = s(call.input.texte)?.slice(0, 80) ?? null;
        const result = await readTender(asUser, tender, query, refs, now, book.postes);
        return result
          ? { result, step: tender.name }
          : { result: "appel d'offres illisible pour le moment", step: null, failed: true };
      }

      case "trouver_prix": {
        const { result, step, failed } = await priceOf(call.input);
        return { result, step, ...(failed ? { failed } : {}) };
      }

      case "voir_entreprise": {
        const result = await readCompany(asUser, artisanId, now);
        return result
          ? { result, step: null }
          : { result: "dossier illisible pour le moment", step: null, failed: true };
      }

      case "relire_conversations": {
        const query = s(call.input.texte)?.slice(0, 80) ?? null;
        const first = agentDate(call.input.du);
        const last = agentDate(call.input.au);
        if (!query && !first) {
          return { result: "des mots ou une période sont attendus", step: null, failed: true };
        }
        let base = asUser
          .from("assistant_messages")
          .select("role, content, created_at, moment")
          .eq("artisan_id", artisanId)
          .eq("status", "terminee")
          .neq("content", "");
        if (first) base = base.gte("created_at", parisLocalToDate(first, "00:00").toISOString());
        if (last) {
          base = base.lt("created_at", parisLocalToDate(addDays(last, 1), "00:00").toISOString());
        }
        const { data, error } = await base.order("created_at", { ascending: false }).limit(1_000);
        if (error) {
          return { result: "conversations illisibles pour le moment", step: null, failed: true };
        }
        const all = rows({ data });
        const found = query ? agentMatches(all, query, (m) => [s(m.content)]) : all;
        return {
          result:
            found
              .slice(0, 25)
              .reverse()
              .map(
                (m) =>
                  `${agentInstant(String(m.created_at))}, ${m.role === "artisan" ? "lui" : "toi"} : ${(s(m.content) ?? "").slice(0, 600)}`,
              )
              .join("\n") || "Rien là-dessus dans vos conversations.",
          step: query,
          failed: found.length === 0,
        };
      }

      default:
        return { result: "ce n'est pas une lecture", step: null, failed: true };
    }
  }

  /** Jours de travaux à venir et absences, ou lien du devis envoyé : relus juste avant d'agir. */
  async function readyWork(call: AgentCall): Promise<void> {
    if (call.tool !== "decaler_travaux" && call.tool !== "envoyer_lien_devis") return;
    const site = chantierOf(call);
    if (!site) return;
    if (call.tool === "envoyer_lien_devis") {
      const quote = [...book.devis.values()].find(
        (q) => q.chantierId === site.id && q.status !== "brouillon",
      );
      const origin = (env("SITE_URLS").split(",")[0] ?? "").trim().replace(/\/$/, "");
      if (!quote || !origin || site.origin !== "client") return;
      const { data } = await asUser.rpc("artisan_quote_link", { p_quote_id: quote.id });
      if (typeof data === "string" && data) book.liens.set(site.id, `${origin}/devis/${data}`);
      return;
    }
    const [slots, absences] = await Promise.all([
      asUser
        .from("chantier_work_slots")
        .select("id, starts_at, ends_at")
        .eq("chantier_id", site.id)
        .gte("starts_at", parisLocalToDate(from, "00:00").toISOString())
        .order("starts_at")
        .limit(120),
      asUser
        .from("artisan_absences")
        .select("id, starts_on, ends_on, label")
        .eq("artisan_id", artisanId)
        .gte("ends_on", from)
        .limit(60),
    ]);
    if (slots.error) throw new Error("jours de travaux illisibles");
    for (const a of rows(absences)) {
      book.absences.set(String(a.id), {
        startsOn: String(a.starts_on),
        endsOn: String(a.ends_on),
        label: s(a.label),
      });
    }
    book.travaux.set(
      site.id,
      rows(slots).map((w) => {
        const start = parisDateTime(new Date(String(w.starts_at)));
        const end = parisDateTime(new Date(String(w.ends_at)));
        return {
          id: String(w.id),
          date: start.date,
          start: minutesToTime(start.minutes),
          end: minutesToTime(end.minutes),
        };
      }),
    );
  }

  /** Courriers à en-tête (F-489), relus une fois par question. */
  let mail: Promise<Letter[] | null> | null = null;
  const letters = () =>
    (mail ??= (async () => {
      const { data, error } = await asUser
        .from("artisan_letters")
        .select(LETTER_COLUMNS)
        .order("updated_at", { ascending: false })
        .limit(100);
      const list = error ? null : parseLetters(data);
      for (const l of list ?? []) {
        refs.ref("courrier", l.id);
        book.courriers.set(l.id, l);
      }
      return list;
    })());

  async function learn(action: Learned, made: Row | null = null) {
    const written = s(made?.courrier_id);
    if (written) {
      mail = null;
      await letters();
      return `courrier [${refs.ref("courrier", written)}]`;
    }
    // Prix ou prix de l'heure changé : la bibliothèque se relit.
    if (action.kind === "ouvrage" || action.kind === "reglages_devis") {
      if (action.kind === "reglages_devis" && "prix_heure_cents" in action.args) {
        // Le réglage est fait : un recalcul raté se rattrape au prochain, il ne le fait pas échouer.
        await refreshWorkPrices(asUser, artisanId).catch(() =>
          console.error("artisan-agent : prix de la bibliothèque pas recalculés"),
        );
      }
      shelf = null;
    }
    return desk.learn(action, made);
  }

  return {
    book,
    refs,
    ready: async (call) => {
      await Promise.all([
        desk.ready(call),
        readyWork(call),
        // Repère d'un courrier écrit dans une réponse d'avant.
        call.tool === "ecrire_courrier" && call.input.courrier ? letters() : null,
      ]);
    },
    learn,
    situation: agentSituationText(situation, book, refs),
    read,
    addressOf: (id) => {
      const c = book.chantiers.get(id);
      return c ? addressWithPlace(c.address, c.place) : null;
    },
    titleOf: (kind, id) =>
      kind === "chantier"
        ? (book.chantiers.get(id)?.client ?? book.chantiers.get(id)?.title ?? null)
        : kind === "demande"
          ? (book.demandes.get(id)?.client ?? null)
          : kind === "appel"
            ? (book.appels.get(id)?.caller ?? null)
            : kind === "appel_offres"
              ? (dossiers.get(id)?.name ?? null)
              : kind === "facture"
                ? (book.factures.get(id)?.numero ?? null)
                : kind === "courrier"
                  ? (book.courriers.get(id)?.recipient ?? null)
                  : null,
  };
}
