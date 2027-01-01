/**
 * Situation de l'artisan donnée à son assistante personnelle (F-422, ADR 0590) : date, compte,
 * demandes, chantiers, devis, argent, messages, appels, agenda des deux semaines, rappels et ce
 * qu'elle a retenu, en texte court avec un repère par chose. Elle répond ainsi à la plupart des
 * questions sans autre lecture. Tout est lu avec la session de la personne (RLS).
 */
import {
  addDays,
  minutesToTime,
  parisDateTime,
  timeToMinutes,
  type Absence,
  type AgendaItem,
  type HoursRange,
} from "./agenda";
import { freeRangesOn, placeAgendaItem } from "./agenda-day";
import { agentEuros } from "./agent-quote";
import { habitLastSaid, habitRhythmSaid } from "./assistant-habits";
import { parisLocalToDate } from "./appointment";
import { artisanAccountText } from "./artisan-assistant";
import { daysUntil } from "./expiry";
import type { MoneyOverview } from "./money-overview";
import {
  agentDay,
  agentInstant,
  agentTime,
  type AgentBook,
  type AgentChantier,
} from "./space-agent-actions";
import { agentCount, agentTenderList, type AgentTender } from "./space-agent-company";
import { agentMemoryLines } from "./space-agent-memory";
import type { AgentRefs } from "./space-agent-tools";
import type { TeamPosition } from "./team";

/** Jours d'agenda donnés d'office. */
export const AGENT_AGENDA_DAYS = 14;
const MAX_CHANTIERS = 40;
const MAX_ROWS = 15;

/** États d'un chantier, dits à l'artisan ; l'ordre range la liste, l'action attendue d'abord. */
export const AGENT_CHANTIER_STATUS: Record<string, string> = {
  devis_en_revision: "devis à modifier à la demande du client",
  rdv_planifie: "visite prévue ou faite, devis à envoyer",
  devis_signe: "devis signé, acompte ou date à confirmer",
  acompte_paye: "acompte réglé, date des travaux à confirmer",
  reserves_a_lever: "réserves à lever",
  en_cours: "travaux en cours",
  travaux_termines: "travaux terminés, réception attendue",
  planifie: "travaux planifiés",
  en_litige: "en litige",
  devis_envoye: "devis envoyé, réponse du client attendue",
  receptionne: "réceptionné",
  demande_envoyee: "nouveau, visite à fixer",
  devis_refuse: "devis refusé",
  cloture: "clôturé",
  annule: "annulé",
};
const CLOSED = new Set(["devis_refuse", "cloture", "annule"]);
const RANK = Object.keys(AGENT_CHANTIER_STATUS);

const clip = (value: string, max: number) => {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
const join = (parts: readonly (string | null | undefined | false)[], by = " | ") =>
  parts.filter(Boolean).join(by);
/** Texte venu d'ailleurs, sur une ligne : il ne peut pas se faire passer pour une autre ligne. */
export const agentFlat = (value: string) =>
  value.trim().replace(/\s*[\r\n\u2028\u2029]+\s*/g, " / ");
const section = (title: string, lines: readonly string[]) =>
  lines.length ? `${title}\n${lines.join("\n")}` : null;

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

/** Horaires supposés d'un artisan qui n'a pas réglé les siens. */
export const AGENT_DEFAULT_HOURS: HoursRange[] = ([1, 2, 3, 4, 5] as const).flatMap((weekday) => [
  { weekday, start: "08:00", end: "12:00" },
  { weekday, start: "13:30", end: "17:30" },
]);

export type AgentAgenda = {
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly (Absence & { id: string })[];
};

/** « visite [C-00a4] Salle de bain (Camille Martin), 06600 Antibes ». */
function itemText(item: AgendaItem, book: AgentBook, refs: Pick<AgentRefs, "ref">): string {
  const c = item.chantierId ? book.chantiers.get(item.chantierId) : undefined;
  const site = item.chantierId
    ? `[${refs.ref("chantier", item.chantierId)}] ${c?.title ?? item.title ?? ""}${c?.client ? ` (${c.client})` : ""}`
    : "";
  const place = item.place ? `, ${item.place}` : "";
  switch (item.kind) {
    case "visite":
      return `visite ${site}${place}${item.confirmation === "a_decaler" ? " (le client demande à décaler)" : item.confirmation === "confirme" ? " (confirmée par le client)" : ""}`;
    case "demarrage":
      return `démarrage ${site}${place}`;
    case "chantier":
      return `travaux ${site}${item.workDay && item.workDay.count > 1 ? `, jour ${item.workDay.index} sur ${item.workDay.count}` : ""}${place}`;
    case "propose":
      return `proposé au client, pas encore choisi${item.requestId ? ` [${refs.ref("demande", item.requestId)}]` : ""}${item.title ? ` ${item.title}` : ""}`;
    case "occupe":
      return "occupé (calendrier du téléphone)";
    case "creneau": {
      const id = item.seriesId ?? item.id;
      const caller = book.creneaux.get(id)?.caller;
      return `bloqué [${refs.ref("creneau", id)}]${item.title ? ` ${item.title}` : ""}${caller ? `, rendez-vous que tu as pris au téléphone avec ${caller}` : ""}${item.seriesId ? ", chaque semaine" : ""}${place}`;
    }
  }
}

/** Agenda jour par jour, avec les moments libres des horaires de travail. */
export function agentAgendaText({
  from,
  to,
  now,
  agenda: { items, hours, absences },
  book,
  refs,
}: {
  from: string;
  to: string;
  now: Date;
  agenda: AgentAgenda;
  book: AgentBook;
  refs: Pick<AgentRefs, "ref">;
}): string {
  const today = parisDateTime(now).date;
  const placed = items.map(placeAgendaItem);
  const lines: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const mine = placed
      .filter((i) => i.date === day)
      .sort((a, b) => a.startMinutes - b.startMinutes)
      .map(
        (i) =>
          `${agentTime(minutesToTime(i.startMinutes))}${i.kind === "demarrage" ? "" : ` à ${agentTime(minutesToTime(Math.min(i.endMinutes, 1439)))}`} ${itemText(i, book, refs)}`,
      );
    const away = absences.find((a) => a.startsOn <= day && day <= a.endsOn);
    const free = freeRangesOn({ date: day, hours, absences, items: placed, now });
    const said = [
      ...(away
        ? [`absent [${refs.ref("absence", away.id)}]${away.label ? ` ${away.label}` : ""}`]
        : []),
      ...mine,
      ...(free.length
        ? [`libre ${free.map((f) => `${agentTime(f.start)} à ${agentTime(f.end)}`).join(" et ")}`]
        : []),
    ];
    lines.push(
      `- ${day} ${agentDay(day)}${day === today ? " (aujourd'hui)" : ""} : ${said.join(" ; ") || (hours.length ? "rien, hors des horaires de travail" : "rien d'inscrit")}`,
    );
  }
  return lines.join("\n");
}

/** Prochains moments libres : un le matin et un l'après-midi d'abord, puis d'autres si besoin. */
export function agentFreeSlots({
  from,
  to,
  now,
  agenda: { items, hours, absences },
  minutes,
  moment = null,
  count = 3,
}: {
  from: string;
  to: string;
  now: Date;
  agenda: AgentAgenda;
  minutes: number;
  moment?: "matin" | "apres_midi" | null;
  count?: number;
}): Date[] {
  const placed = items.map(placeAgendaItem);
  const soon = now.getTime() + 2 * 3_600_000;
  const first: Date[] = [];
  const more: Date[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const starts = freeRangesOn({
      date: day,
      hours: hours.length ? hours : AGENT_DEFAULT_HOURS,
      absences,
      items: placed,
      now,
      minMinutes: minutes,
    }).flatMap((range) => {
      const out: number[] = [];
      const end = timeToMinutes(range.end) - minutes;
      // Heures rondes ou demies : « 10 h 10 » ne se propose pas à un client.
      for (let m = Math.ceil(timeToMinutes(range.start) / 30) * 30; m <= end; m += 30) out.push(m);
      return out;
    });
    for (const half of ["matin", "apres_midi"] as const) {
      if (moment && moment !== half) continue;
      starts
        .filter((m) => m < 720 === (half === "matin"))
        .map((m) => parisLocalToDate(day, minutesToTime(m)))
        .filter((at) => at.getTime() >= soon)
        .forEach((at, rank) => (rank === 0 ? first : more).push(at));
    }
    if (first.length >= count) break;
  }
  return [...first, ...more].slice(0, count).sort((a, b) => a.getTime() - b.getTime());
}

// ---------------------------------------------------------------------------
// Situation
// ---------------------------------------------------------------------------

export type AgentSituation = {
  now: Date;
  position: TeamPosition;
  /** Prénom de la personne et nom de l'entreprise. */
  firstName: string | null;
  company: string | null;
  /** `my_assistant_context`. */
  account: unknown;
  requests: readonly {
    request_id: string;
    status: string;
    summary: string | null;
    trade_label: string | null;
    client_first_name: string | null;
    ville_nom: string | null;
    urgence: boolean | null;
    expires_at: string | null;
    created_at: string;
  }[];
  conversations: readonly {
    chantier_id: string;
    title: string | null;
    other_name: string | null;
    unread: number;
    last_body: string | null;
    last_mine: boolean | null;
    last_at: string | null;
    closed: boolean | null;
  }[];
  quotes: readonly {
    quote_id: string;
    chantier_id: string;
    status: string;
    numero: string | null;
    client_name: string | null;
    title: string | null;
    total_ttc_cents: number | null;
    sent_at: string | null;
    open_count: number | null;
    updated_at: string;
  }[];
  money: MoneyOverview | null;
  /** Appels d'offres encore à rendre. */
  tenders?: readonly AgentTender[];
  calls: readonly {
    id: string;
    caller_name: string | null;
    caller_phone: string | null;
    city: string | null;
    outcome: string;
    summary: string | null;
    started_at: string;
  }[];
  agenda: AgentAgenda;
  /** L'agenda n'a pas pu être lu en entier. */
  agendaMissing?: boolean;
};

const OUTCOME: Record<string, string> = {
  urgent: "URGENT",
  rendez_vous: "rendez-vous pris",
  message: "message",
  demarchage: "démarchage",
  manque: "appel non pris, à rappeler",
  sans_suite: "sans suite",
};
export const agentCallOutcome = (outcome: string) => OUTCOME[outcome] ?? outcome;

/** Ligne d'un chantier : repère, titre, client, état, lieu et visite. */
export function agentChantierLine(
  c: AgentChantier,
  refs: Pick<AgentRefs, "ref">,
  now: Date,
): string {
  const today = parisDateTime(now).date;
  const visit = c.visit
    ? `${new Date(c.visit.startsAt).getTime() > now.getTime() ? "visite prévue" : "visite faite"} ${agentInstant(c.visit.startsAt, today)}`
    : null;
  return `- [${refs.ref("chantier", c.id)}] ${join([
    clip(c.title, 160),
    c.client ? clip(c.client, 80) : null,
    AGENT_CHANTIER_STATUS[c.status] ?? c.status,
    c.place,
    visit,
    c.origin === "client" ? "client de l'entreprise, hors MENAO" : null,
  ])}`;
}

const SAID: Record<string, string> = {
  envoye: "envoyé",
  signe: "signé",
  refuse: "refusé",
  revision_demandee: "modification demandée par le client",
  remplace: "remplacé par une nouvelle version",
  en_attente: "en attente",
  en_cours: "en cours",
  paye: "payé",
  echoue: "échoué",
  annule: "annulé",
  demarrage: "paiement au démarrage",
  acompte_avenant: "acompte de l'avenant",
  retenue: "retenue de garantie",
  envoyee: "attend sa réponse",
  acceptee: "acceptée",
  refusee: "refusée",
  expiree: "expirée",
  annulee: "annulée",
  a_verifier: "en vérification",
};
/** Statut ou nature d'un devis, d'un paiement ou d'une demande, en français. */
export const agentSaid = (code: unknown): string => SAID[String(code)] ?? String(code ?? "");

/** Jours de calendrier passés, à Paris : hier à 18 h, c'est « hier », même à 8 h du matin. */
function since(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const days = -daysUntil(parisDateTime(new Date(iso)).date, parisDateTime(now).date);
  return days < 1 ? "aujourd'hui" : days === 1 ? "hier" : `il y a ${days} jours`;
}

/** Situation complète, en texte ; le carnet (`book`) doit déjà contenir ce qui est cité. */
export function agentSituationText(
  s: AgentSituation,
  book: AgentBook,
  refs: Pick<AgentRefs, "ref">,
): string {
  const { now } = s;
  const today = parisDateTime(now);
  const chantiers = [...book.chantiers.values()];
  const open = chantiers
    .filter((c) => !CLOSED.has(c.status))
    .sort((a, b) => RANK.indexOf(a.status) - RANK.indexOf(b.status));
  const waiting = s.requests.filter((r) => r.status === "envoyee");
  const drafts = s.quotes.filter((q) => q.status === "brouillon");
  const sent = s.quotes.filter((q) => q.status === "envoye");
  const quoteLine = (q: AgentSituation["quotes"][number]) =>
    `- [${refs.ref("devis", q.quote_id)}] ${join([
      `chantier [${refs.ref("chantier", q.chantier_id)}] ${clip(q.title ?? "", 160)}`,
      q.client_name,
      q.status === "brouillon" ? "brouillon" : join(["envoyé", since(q.sent_at, now)], " "),
      q.status === "envoye" ? (q.open_count ? "ouvert par le client" : "pas encore ouvert") : null,
      q.total_ttc_cents ? `${agentEuros(q.total_ttc_cents)} TTC` : null,
    ])}`;
  const unread = s.conversations.filter((c) => c.unread > 0 && !c.closed);
  const talk = (c: AgentSituation["conversations"][number]) =>
    `- [${refs.ref("chantier", c.chantier_id)}] ${join([
      c.other_name,
      clip(c.title ?? "", 160),
      `${c.unread} à lire`,
      since(c.last_at, now),
      c.last_body && !c.last_mine
        ? `dernier message du client : « ${clip(c.last_body, 220)} »`
        : null,
    ])}`;
  const due = s.money
    ? [
        ...s.money.open.map(
          (o) =>
            `- [${refs.ref("chantier", o.chantierId)}] ${join([
              book.chantiers.get(o.chantierId)?.client,
              o.chantier,
              `${o.kind === "acompte" ? "acompte" : o.kind === "demarrage" ? "paiement au démarrage" : o.kind === "solde" ? "solde" : "paiement"} de ${agentEuros(o.amountCents)}`,
              o.since ? `dû depuis ${since(o.since, now)?.replace(/^il y a /, "")}` : null,
              o.lastReminder ? `relancé ${since(o.lastReminder, now)}` : "jamais relancé",
            ])}`,
        ),
        ...s.money.openInvoices.map(
          (i) =>
            `- [${refs.ref("facture", i.invoiceId)}] ${join([`facture ${i.numero}`, i.client, i.title, agentEuros(i.amountCents), i.dueOn ? `à régler le ${agentDay(i.dueOn, today.date)}` : null])}`,
        ),
      ]
    : [];
  const more = (all: number, shown: number, what: string) =>
    all > shown ? [`(${all - shown} autres ${what} : utilise chercher)`] : [];

  return [
    `Nous sommes le ${agentDay(today.date)} ${today.date.slice(0, 4)} (${today.date}), il est ${agentTime(minutesToTime(today.minutes))} à Paris.`,
    join(["Tu parles à", s.firstName ?? "l'artisan", s.company ? `de ${s.company}` : null], " ") +
      ".",
    artisanAccountText(s.account),
    section(
      "CE QUE TU AS RETENU",
      agentMemoryLines(book.memoire.values(), refs, {
        clients: new Set(open.flatMap((c) => c.clientId ?? [])),
        chantiers: new Set(open.map((c) => c.id)),
      }),
    ),
    section(
      "DEMANDES QUI ATTENDENT UNE RÉPONSE",
      waiting
        .slice(0, MAX_ROWS)
        .map(
          (r) =>
            `- [${refs.ref("demande", r.request_id)}] ${join([
              clip(r.summary ?? r.trade_label ?? "Demande", 160),
              r.client_first_name,
              r.ville_nom,
              r.urgence ? "URGENT" : null,
              !r.expires_at
                ? null
                : new Date(r.expires_at).getTime() > now.getTime()
                  ? `répondre avant ${agentInstant(r.expires_at, today.date)}`
                  : "délai de réponse dépassé",
            ])}`,
        ),
    ),
    section("MESSAGES NON LUS", unread.slice(0, MAX_ROWS).map(talk)),
    section(
      "APPELS PRIS PAR LA SECRÉTAIRE, À TRAITER",
      s.calls
        .slice(0, MAX_ROWS)
        .map(
          (c) =>
            `- [${refs.ref("appel", c.id)}] ${join([
              clip(c.caller_name ?? "Appelant inconnu", 80),
              c.caller_phone,
              c.city ? clip(c.city, 80) : null,
              agentCallOutcome(c.outcome),
              agentInstant(c.started_at, today.date),
              c.summary ? clip(c.summary, 260) : null,
            ])}`,
        ),
    ),
    section("CHANTIERS OUVERTS", [
      ...open.slice(0, MAX_CHANTIERS).map((c) => agentChantierLine(c, refs, now)),
      ...more(open.length, MAX_CHANTIERS, "chantiers"),
    ]),
    chantiers.length > open.length
      ? `${agentCount(chantiers.length - open.length, "chantier terminé, annulé ou refusé", "chantiers terminés, annulés ou refusés")} : utilise chercher.`
      : null,
    section("DEVIS À FINIR", [
      ...drafts.slice(0, MAX_ROWS).map(quoteLine),
      ...more(drafts.length, MAX_ROWS, "devis"),
    ]),
    section("DEVIS EN ATTENTE DU CLIENT", [
      ...sent.slice(0, MAX_ROWS).map(quoteLine),
      ...more(sent.length, MAX_ROWS, "devis"),
    ]),
    section(
      "APPELS D'OFFRES À RENDRE",
      agentTenderList(s.tenders ?? [], refs, now).slice(0, MAX_ROWS),
    ),
    section("À ENCAISSER", due.slice(0, MAX_ROWS * 2)),
    section(
      "VIREMENTS ANNONCÉS PAR DES CLIENTS, À VÉRIFIER SUR LE COMPTE",
      [...book.virements.values()]
        .slice(0, MAX_ROWS)
        .map(
          (v) =>
            `- [${refs.ref("virement", v.id)}] ${v.client} | ${agentEuros(v.cents)} | chantier [${refs.ref("chantier", v.chantierId)}]`,
        ),
    ),
    s.agendaMissing
      ? "AGENDA : illisible pour le moment ; dis-le et propose d'ouvrir l'agenda."
      : `AGENDA DES ${AGENT_AGENDA_DAYS} PROCHAINS JOURS${s.agenda.hours.length ? "" : " (horaires de travail pas encore réglés)"}\n${agentAgendaText(
          {
            from: today.date,
            to: addDays(today.date, AGENT_AGENDA_DAYS - 1),
            now,
            agenda: s.agenda,
            book,
            refs,
          },
        )}`,
    section(
      "RAPPELS PROGRAMMÉS",
      [...book.rappels].map(
        ([id, r]) => `- [${refs.ref("rappel", id)}] ${agentInstant(r.at, today.date)} : ${r.text}`,
      ),
    ),
    section(
      "TES HABITUDES, QU'IL T'A CONFIÉES",
      [...book.habitudes.values()].map(
        (h) =>
          `- [${refs.ref("habitude", h.id)}] ${join([
            h.titre,
            habitRhythmSaid(h.rythme, h.heure),
            h.actif ? null : "en pause",
            habitLastSaid(h, now),
          ])}`,
      ),
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}

// ---------------------------------------------------------------------------
// Recherche
// ---------------------------------------------------------------------------

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const CIVILITY = /(^|[^\p{L}])(?:m\.|mr\.?|mme\.?|mlle\.?|monsieur|madame|mademoiselle)(?=\s|$)/giu;
/** Ce qui est cherché, sans la civilité : « Mme Lambert » retrouve « Sophie Lambert ». */
export function agentQuery(said: string): string {
  const text = said.trim();
  return text.replace(CIVILITY, "$1").replace(/\s+/g, " ").trim() || text;
}

/** Mots de liaison, qui ne disent rien de ce qui est cherché. */
const LINKS = new Set("au aux chez de des du en et la le les pour sur un une".split(" "));

/** Lignes qui contiennent tous les mots cherchés, sans accents ni majuscules ; les chiffres se
 * comparent sans espaces (« 06 12 » trouve « +33612… »). */
export function agentMatches<T>(
  rows: readonly T[],
  query: string,
  textOf: (row: T) => readonly (string | null | undefined)[],
): T[] {
  const all = fold(agentQuery(query))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1);
  const telling = all.filter((w) => !LINKS.has(w));
  const words = telling.length > 0 ? telling : all;
  const digits = query.replace(/\D/g, "").replace(/^0/, "");
  return rows.filter((row) => {
    const text = fold(textOf(row).filter(Boolean).join(" "));
    if (words.length > 0 && words.every((w) => text.includes(w))) return true;
    return digits.length >= 6 && text.replace(/\D/g, "").includes(digits);
  });
}
