import "server-only";
import {
  COMMERCIAL_SECTORS,
  COMMERCIAL_TERRITORIES,
  FLEET_TARGET,
  addDays,
  mondayOf,
  parisDay,
  parisLocalToDate,
} from "@menao/core";
import type { AgendaEntry, TodoItem } from "../agenda-data";
import { demoAlerts } from "./artisans";
import {
  DEMO_PACE,
  demoId,
  demoPortfolio,
  placeOf,
  tradeOf,
  workday,
  type DemoProspect,
} from "./portfolio";
import type { Args } from "./prospects";
import { demoAppointments } from "./team";

/**
 * Espace des conseillers V3 dans la démo (F-514, ADR 0673) : semaine, « À faire », numéros, livret,
 * livre d'or, bilan, couverture et espace du responsable. Tout vient du portefeuille de Sarah ; ses
 * collègues et les mots du livre d'or sont fictifs.
 */

const dayOf = (iso: string) => parisDay(iso);

/** Entreprise d'un prospect ou d'un artisan de la démo, telle que l'agenda la donne. */
const place = (p: DemoProspect) => ({
  name: p.nom,
  contact: p.first,
  trade: null,
  ape_code: tradeOf(p).ape,
  city: placeOf(p).commune,
  address: p.address,
  phone: p.phone,
  email: null,
  lat: p.lat,
  lng: p.lon,
  prospect_id: p.id,
  artisan_id: null,
});

const BLANK = {
  name: null,
  contact: null,
  trade: null,
  ape_code: null,
  city: null,
  address: null,
  phone: null,
  email: null,
  note: null,
  lat: null,
  lng: null,
  status: "prevu",
  outcome: null,
  prospect_id: null,
  artisan_id: null,
  stops: null,
} as const;

/** Rendez-vous de la semaine, en plus de ceux du jour : jour travaillé, heure, genre, durée. */
const WEEK = [
  [-2, "08:30", "rdv", 45],
  [-2, "14:00", "rdv", 45],
  [-1, "09:00", "rdv", 30],
  [-1, "17:30", "appel", 15],
  [1, "14:30", "rdv", 45],
  [2, "08:00", "rdv", 30],
  [2, "11:00", "appel", 15],
  [3, "09:30", "rdv", 45],
  [3, "15:00", "rdv", 30],
  [4, "13:45", "appel", 15],
  [5, "08:30", "rdv", 45],
  [6, "10:00", "rdv", 45],
  [8, "09:00", "rdv", 30],
] as const;

/** « Ma semaine » : ses rendez-vous, ceux pris par Manon et un temps à elle. */
export function demoAgenda(args: Args = {}): AgendaEntry[] {
  const { prospects, today } = demoPortfolio();
  const from = String(args.p_from ?? today);
  const to = String(args.p_to ?? today);
  const mine = prospects.filter((p) => p.kind === "mine" && !p.artisan);
  const meeting = mine
    .filter((p) => p.status === "rdv_pris" && p.next && dayOf(p.next) >= today)
    .map((p): AgendaEntry => ({
      ...BLANK,
      ...place(p),
      source: "agenda",
      id: p.id,
      kind: "rdv",
      starts_at: p.next as string,
      minutes: 45,
      note: p.notes ?? p.reports[0]?.summary ?? null,
    }));
  const others = mine.filter((p) => p.status === "demo_faite" || p.status === "a_contacter");
  const week = WEEK.flatMap(([n, time, kind, minutes], i): AgendaEntry[] => {
    const p = others[i * 2];
    if (!p) return [];
    return [
      {
        ...BLANK,
        ...place(p),
        source: "agenda",
        id: demoId(6_100 + i),
        kind,
        starts_at: parisLocalToDate(workday(today, n), time).toISOString(),
        minutes,
        note: p.notes ?? p.reports[0]?.summary ?? null,
        status: n < 0 ? "fait" : "prevu",
        outcome: n < 0 ? (i % 2 ? "a_rappeler" : "interesse") : null,
      },
    ];
  });
  const manon = demoAppointments().map((a): AgendaEntry => ({
    ...BLANK,
    source: "manon",
    id: a.id,
    kind: a.kind === "appel" ? "appel" : "rdv",
    starts_at: a.starts_at,
    minutes: a.kind === "appel" ? 15 : 30,
    name: a.first_name,
    contact: a.first_name,
    trade: a.trade,
    city: a.city,
    address: a.address,
    phone: a.phone,
    email: a.email,
    note: a.reason,
  }));
  const own: AgendaEntry = {
    ...BLANK,
    source: "agenda",
    id: demoId(6_190),
    kind: "perso",
    starts_at: parisLocalToDate(workday(today, 3), "12:30").toISOString(),
    minutes: 90,
    name: "Déjeuner",
  };
  return [...meeting, ...week, ...manon, own]
    .filter((e) => dayOf(e.starts_at) >= from && dayOf(e.starts_at) <= to)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

const LINE = {
  at: null,
  name: null,
  contact: null,
  phone: null,
  title: null,
  detail: null,
  action: null,
  steps: [],
  prospect_id: null,
  artisan_id: null,
  source: null,
} as const;

/** « À faire » : deux retards, le jour, puis la semaine. */
export function demoTodo(): TodoItem[] {
  const { prospects, today } = demoPortfolio();
  const end = addDays(today, 30);
  const calls = prospects.filter(
    (p) => p.kind === "mine" && p.next && p.status !== "rdv_pris" && p.status !== "pas_interesse",
  );
  const followUps = calls
    .filter((p) => dayOf(p.next as string) <= end)
    .map((p): TodoItem => ({
      ...LINE,
      steps: [],
      subject: `relance:${p.id}`,
      kind: "relance",
      due_on: dayOf(p.next as string),
      at: p.next,
      name: p.nom,
      phone: p.phone,
      detail: p.reports[0]?.next_action_label ?? null,
      prospect_id: p.id,
    }))
    .sort((a, b) => a.due_on.localeCompare(b.due_on));
  const late = followUps.filter((r) => r.due_on < today).slice(-2);
  const alerts = demoAlerts().map((a): TodoItem => ({
    ...LINE,
    subject: a.subject,
    kind: a.kind as TodoItem["kind"],
    due_on:
      a.kind === "fin_essai" && addDays(dayOf(a.at), -3) > today ? addDays(dayOf(a.at), -3) : today,
    at: a.at,
    name: a.entreprise,
    contact: a.first_name,
    phone: a.phone,
    steps: a.steps,
    artisan_id: a.artisan_id,
  }));
  const shown = calls[3];
  const tasks: TodoItem[] = [
    {
      ...LINE,
      steps: [],
      subject: `tache:${demoId(6_200)}`,
      kind: "tache",
      due_on: today,
      title: "Reprendre des cartes de visite",
      detail: "Il en reste une dizaine.",
      source: "perso",
    },
    ...(shown
      ? [
          {
            ...LINE,
            steps: [],
            subject: `tache:${demoId(6_201)}`,
            kind: "tache" as const,
            due_on: workday(today, 1),
            name: shown.nom,
            phone: shown.phone,
            title: `Savoir si ${shown.nom} a lu la présentation`,
            action: "appeler" as const,
            prospect_id: shown.id,
            source: "presentation",
          },
        ]
      : []),
  ];
  return [...late, ...alerts, ...tasks, ...followUps.filter((r) => r.due_on >= today)];
}

/** Numéros de ses prospects demandés, et de tous ses artisans. */
export function demoPhones(args: Args = {}) {
  const { artisans, prospects } = demoPortfolio();
  const asked = new Set(Array.isArray(args.p_prospects) ? args.p_prospects : []);
  return [
    ...artisans.map((a) => ({ id: a.id, phone: a.phone })),
    ...prospects
      .filter((p) => p.kind === "mine" && asked.has(p.id))
      .map((p) => ({ id: p.id, phone: p.phone })),
  ];
}

/** Présentations déjà envoyées (table `commercial_booklets`). */
export function demoBooklets() {
  const { prospects, today } = demoPortfolio();
  const mine = prospects.filter((p) => p.kind === "mine" && p.status === "demo_faite");
  return (
    [
      [1, "sms", 3],
      [2, "whatsapp", 1],
      [4, "sms", 0],
      [7, "email", 2],
    ] as const
  ).flatMap(([days, channel, opens], i) => {
    const p = mine[i];
    if (!p) return [];
    const at = (n: number, time: string) =>
      parisLocalToDate(workday(today, -n), time).toISOString();
    return [
      {
        id: demoId(6_300 + i),
        company: p.nom,
        channel,
        created_at: at(days, "11:20"),
        opens,
        last_opened_at: opens ? at(Math.max(1, days - 1), "19:45") : null,
        prospect_id: p.id,
        artisan_id: null,
      },
    ];
  });
}

const WORDS = [
  "Sarah est passée deux fois sur le chantier. Elle a tout fait avec moi, j'ai juste pris mes papiers en photo.",
  "Mon premier devis est parti le soir même, dicté dans la camionnette. Merci pour la patience !",
  "Je n'aime pas les ordinateurs. Elle m'a montré une fois, et ça roule.",
  "Franche et ponctuelle. Quand je l'appelle, elle répond.",
];

/** Le livre d'or de Sarah : quatre mots d'artisans et un bravo de MENAO. */
export function demoGuestbook() {
  const { artisans, today } = demoPortfolio();
  const active = artisans.filter((a) => a.sub === "active").slice(3);
  const at = (n: number) => parisLocalToDate(workday(today, -n), "18:10").toISOString();
  return {
    words: [
      ...WORDS.map((body, i) => ({
        id: demoId(6_400 + i),
        kind: "mot",
        body,
        author: active[i * 4]?.first ?? "Julien",
        company: active[i * 4]?.nom ?? null,
        for: null,
        new: i === 0,
        mine: true,
        at: at([1, 9, 21, 34][i] ?? 40),
      })),
      {
        id: demoId(6_410),
        kind: "bravo",
        body: "Sept artisans validés en une semaine, et aucun dossier en attente. Bravo Sarah.",
        author: "Mickaël",
        company: null,
        for: null,
        new: false,
        mine: true,
        at: at(6),
      },
    ].sort((a, b) => b.at.localeCompare(a.at)),
    waiting: 1,
  };
}

/** De la visite à l'abonnement, maintenant et au début du mois. */
export function demoScorecard() {
  const { artisans, prospects, start, today } = demoPortfolio();
  const month = parisLocalToDate(`${today.slice(0, 7)}-01`, "00:00").toISOString();
  const now = new Date().toISOString();
  const at = (until: string) => {
    const signed = artisans.filter((a) => a.signedAt <= until);
    const followed = prospects.filter(
      (p) => p.kind === "mine" && !p.artisan && p.reports.some((r) => r.created_at <= until),
    );
    return {
      met: signed.length + followed.length,
      signups: signed.length,
      validated: signed.filter((a) => a.validatedAt && a.validatedAt <= until).length,
      subscribed: signed.filter((a) => a.firstPaidAt && a.firstPaidAt <= until).length,
      trials_done: signed.filter(
        (a) =>
          (a.firstPaidAt && a.firstPaidAt <= until) || (a.trialEnd !== null && a.trialEnd <= until),
      ).length,
    };
  };
  return { now: at(now), before: at(month), since: start };
}

/** Part de l'objectif déjà couverte, case après case : des vides, des secteurs bien remplis. */
const COVER = [1, 0.8, 0, 0.65, 0.9, 0.45, 1, 0.25, 0.75, 1, 0.6];
export function demoCoverage() {
  return Object.entries(FLEET_TARGET).flatMap(([trade, bySector], t) =>
    COMMERCIAL_SECTORS.flatMap((sector, s) => {
      const artisans = Math.round(
        (bySector[sector.number] ?? 0) * (COVER[(t * 5 + s * 3) % COVER.length] ?? 0),
      );
      const postal_code = sector.postalCodes[0];
      return artisans > 0 && postal_code ? [{ trade, postal_code, artisans }] : [];
    }),
  );
}

/** Une personne de l'équipe fictive : secteur, contrat, semaine, parcours. */
const TEAM = [
  {
    nom: "Inès M.",
    emploi: "salarie",
    sector: 3,
    done: [7, 8, 6, 7, 8, 7, 7],
    funnel: { met: 212, signups: 131, validated: 118, subscribed: 82, trials_done: 97 },
    late: [],
    agenda: [3, 1, 2],
  },
  {
    nom: "Léa F.",
    emploi: "salarie",
    sector: 2,
    done: [2, 3, 3, 4, 3, 4, 4],
    funnel: { met: 168, signups: 62, validated: 51, subscribed: 27, trials_done: 41 },
    late: [4, 3, 2],
    agenda: [2, 2, 1],
  },
  {
    nom: "Thomas R.",
    emploi: "independant",
    sector: 1,
    done: [5, 4, 6, 5, 5, 6, 5],
    funnel: { met: 149, signups: 83, validated: 74, subscribed: 48, trials_done: 58 },
    late: [1],
    agenda: null,
  },
] as const;

const lineOf = (row: TodoItem) => ({
  kind: row.kind,
  name: row.name,
  title: row.title,
  detail: row.detail,
  due_on: row.due_on,
});

/** L'espace du responsable, montré dans la démo : Sarah et ses trois collègues. */
export function demoLeadTeam() {
  const { prospects, today, weeks } = demoPortfolio();
  const monday = mondayOf(today);
  const share = (weeks.at(-1)?.validated ?? 0) / DEMO_PACE.rythme_semaine;
  const others = prospects.filter((p) => p.kind === "other");
  const own = demoTodo();
  const colleagues = TEAM.map((m, i) => {
    const names = others.slice(i * 6, i * 6 + 6);
    return {
      id: demoId(6_500 + i),
      nom: m.nom,
      emploi: m.emploi,
      zone: [...(COMMERCIAL_TERRITORIES.find((s) => s.number === m.sector)?.postalCodes ?? [])],
      phone: `+3363998002${i + 1}`,
      weeks: [...m.done, Math.round((m.done.at(-1) ?? 0) * share)].map((valides, w) => ({
        semaine: addDays(monday, -7 * (7 - w)),
        valides,
        objectif: DEMO_PACE.rythme_semaine,
      })),
      funnel: m.funnel,
      late: m.late.map((days, j) => ({
        kind: j === 0 ? "bloque" : "relance",
        name: names[j]?.nom ?? null,
        title: null,
        detail: null,
        due_on: addDays(today, -days),
      })),
      today: [
        {
          kind: i === 1 ? "bloque" : "fin_essai",
          name: names[4]?.nom ?? null,
          title: null,
          detail: null,
          due_on: today,
        },
      ],
      agenda: m.agenda
        ? [0, 1, 2, 3, 4].flatMap((d) => {
            const day = addDays(monday, d);
            const [visits, calls, tour] = m.agenda;
            return [
              { day, kind: "rdv", count: ((d + i) % 3) + visits - 1 },
              ...((d + i) % 2 ? [{ day, kind: "appel", count: calls }] : []),
              ...(d === tour ? [{ day, kind: "tournee", count: 1 }] : []),
            ];
          })
        : null,
    };
  });
  const sarah = {
    id: demoId(6_510),
    nom: "Sarah K.",
    emploi: "independant",
    zone: [...(COMMERCIAL_TERRITORIES.find((s) => s.number === 1)?.postalCodes ?? [])],
    phone: "+33639980010",
    weeks: weeks.slice(-8).map((w) => ({
      semaine: w.monday,
      valides: w.validated,
      objectif: DEMO_PACE.rythme_semaine,
    })),
    funnel: demoScorecard().now,
    late: own.filter((r) => r.due_on < today).map(lineOf),
    today: own.filter((r) => r.due_on === today).map(lineOf),
    agenda: null,
  };
  return { today, members: [...colleagues.slice(0, 2), sarah, ...colleagues.slice(2)] };
}
