import "server-only";
import {
  STATEMENT_DAY,
  addDays,
  mondayOf,
  orderStops,
  parisLocalToDate,
  parisToday,
  payoutDate,
  routeMeters,
  trialEndAfterGoLive,
  weekdayOf,
  type ArtisanAttention,
  type TourOutcome,
} from "@menao/core";
import {
  DAY,
  HOT,
  NOTES,
  OBJECTIONS,
  PLACES,
  PREPARED,
  RECENT,
  REPORTS,
  STALLED,
  STREETS,
  TRADES,
  companies,
  parsePicks,
  type Named,
} from "./names";

/**
 * Portefeuille fictif de Sarah K. (F-373, ADR 0544) : six mois de terrain dans le 06, calculés
 * d'après le jour d'ouverture. Tous les écrans de la démo en découlent (artisans, prospects,
 * tournées, primes, relevés, rythme) : un artisan validé compte partout le même jour, et une prime
 * relevée se retrouve dans la facture du mois. Rien n'est lu ni écrit en base. Téléphones pris dans
 * les plages réservées par l'Arcep à la fiction ; SIRET hors du registre.
 */

/** Identifiant fictif : jamais celui d'une ligne de la base. */
export const demoId = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const id = demoId;

/** Prospect du jour dont la fiche du copilote est montrée depuis l'accueil. */
export const DEMO_COPILOT_PROSPECT = demoId(5_400);

/** Artisans validés par semaine, de l'arrivée de Sarah à la semaine dernière. */
const WEEKS = [2, 3, 4, 4, 5, 5, 6, 5, 6, 7, 6, 5, 7, 6, 7, 6, 7, 8, 6, 7, 7, 6, 8, 7, 6];
/** Validés de la semaine en cours, d'après le nombre de jours travaillés depuis lundi. */
const CURRENT_WEEK = [0, 1, 3, 4, 5, 6];
/** Objectif de l'équipe (ADR 0381) : 7 par semaine, 3 les deux premières. */
export const DEMO_PACE = {
  rythme_semaine: 7,
  rythme_demarrage: 3,
  semaines_demarrage: 2,
  repere_visites_jour: 8,
} as const;

/** Barème des primes (ADR 0366), en centimes. */
export const DEMO_BONUS = { validation: 11_000, base: 3_000, premium: 10_000, entreprise: 20_000 };
type Plan = "base" | "premium" | "entreprise";
type FollowStatus = "a_contacter" | "rdv_pris" | "demo_faite" | "pas_interesse";

export type DemoReport = {
  id: string;
  summary: string;
  interest: "chaud" | "tiede" | "froid";
  objections: string[];
  next_action_label: string | null;
  created_at: string;
};

export type DemoArtisan = Named & {
  id: string;
  rank: number;
  prospectId: string;
  siret: string;
  phone: string;
  status: "brouillon" | "en_verification" | "valide";
  missing: string[];
  visible: boolean;
  attention: ArtisanAttention | null;
  visitAt: string;
  preparedAt: string | null;
  signedAt: string;
  submittedAt: string | null;
  validatedAt: string | null;
  plan: Plan | null;
  sub: "trialing" | "active" | "past_due" | "canceled" | null;
  trialEnd: string | null;
  firstPaidAt: string | null;
  lastSeen: string;
  via: "code" | "contact" | "pub";
};

export type DemoProspect = Named & {
  id: string;
  siret: string;
  kind: "mine" | "other" | "free";
  lat: number;
  lon: number;
  rge: boolean;
  created: string;
  staff: string;
  address: string;
  phone: string;
  status: FollowStatus | null;
  next: string | null;
  notes: string | null;
  reports: DemoReport[];
  artisan: DemoArtisan | null;
};

export type DemoBonus = {
  id: string;
  artisanId: string;
  artisan: string;
  kind: "validation" | "abonnement";
  plan: Plan | null;
  cents: number;
  at: string;
  paidAt: string | null;
};

export type DemoStatement = {
  id: string;
  start: string;
  end: string;
  issuedAt: string;
  lines: DemoBonus[];
  cents: number;
  number: string;
  invoicedAt: string | null;
  paidAt: string | null;
};

export type DemoTour = {
  id: string;
  startedAt: string;
  endedAt: string;
  metiers: string[];
  meters: number;
  signups: number;
  stops: { prospect: DemoProspect; outcome: TourOutcome; visitedAt: string }[];
};

export type Portfolio = {
  today: string;
  /** Jour d'arrivée de Sarah : un lundi. */
  start: string;
  weeks: { monday: string; validated: number }[];
  artisans: DemoArtisan[];
  prospects: DemoProspect[];
  bonuses: DemoBonus[];
  statements: DemoStatement[];
  tours: DemoTour[];
  hot: Named[];
  prepared: Named[];
};

const HOLIDAYS = "01-01 05-01 05-08 07-14 08-15 11-01 11-11 12-25".split(" ");
const isWorked = (day: string) => weekdayOf(day) <= 5 && !HOLIDAYS.includes(day.slice(5));
/** N-ième jour travaillé avant (négatif) ou après un jour ; 0 : ce jour-là, quel qu'il soit. */
export function workday(from: string, n: number): string {
  let day = from;
  for (let left = Math.abs(n); left > 0;) {
    day = addDays(day, Math.sign(n));
    if (isWorked(day)) left--;
  }
  return day;
}
/** Jamais un dimanche : la veille. */
const notSunday = (day: string) => (weekdayOf(day) === 7 ? addDays(day, -1) : day);
/** Une tournée se fait un jour travaillé : sinon, le précédent. */
const onWorkday = (day: string) => (isWorked(day) ? day : workday(day, -1));

const pick = <T>(list: readonly T[], n: number): T => list[n % list.length] as T;

const VISIT_TIMES = ["07:40", "08:15", "09:10", "10:30", "11:20", "13:45", "15:05", "16:30"];
const VALIDATION_TIMES = ["08:20", "09:05", "10:40", "11:15", "14:10", "15:35", "16:20"];
const SIGN_LAG = [2, 1, 4, 3, 6, 2, 1, 5, 3, 8];
const VISIT_LAG = [0, 0, 1, 0, 3, 0, 7, 0, 2, 0, 12, 0];
/** Tournées racontées dans l'application : chacune a donné l'inscription de cet artisan. */
const TOUR_RANKS = [150, 144, 138, 131, 124];
const TOUR_STOPS = 9;
const INVISIBLE = [139, 143];
const PAST_DUE = [31, 58];
/** Âge en jours travaillés des huit derniers dossiers (le plus récent d'abord) et ce qu'il manque. */
const ROUTE_AGE = [0, 1, 1, 1, 2, 2, 3, 4];
const DRAFT_MISSING = [["documents", "profil"], ["profil"], ["documents"]];
/** Dossiers bloqués : âge en jours travaillés, étapes à finir. */
const STALLED_AT = [
  [12, ["charte", "documents"]],
  [8, ["documents"]],
  [5, ["documents", "profil"]],
  [4, ["profil"]],
] as const;
const TOUR_TRADE: Record<string, string> = {
  P: "plombiers",
  C: "plombiers",
  E: "electriciens",
  M: "macons",
  Z: "macons",
  K: "carreleurs",
  T: "peintres",
  F: "peintres",
  W: "menuisiers",
  S: "menuisiers",
  R: "couvreurs",
  A: "etancheurs",
  G: "platriers",
  J: "paysagistes",
};

const RESERVED = [RECENT, STALLED, DAY, HOT, PREPARED].flatMap((t) =>
  parsePicks(t).map((c) => c.nom),
);
const FREE_COUNT = 1_320;
const OTHER_COUNT = 34;
/** Prospects suivis sans inscription, en plus de ceux du jour. */
const FOLLOWED: readonly [FollowStatus, number][] = [
  ["rdv_pris", 8],
  ["demo_faite", 17],
  ["a_contacter", 37],
  ["pas_interesse", 41],
];

function build(today: string, now: Date): Portfolio {
  // Un fait du jour n'arrive jamais plus tard que maintenant.
  const latest = now.getTime() - 5 * 60_000;
  const past = (day: string, time: string) =>
    new Date(Math.min(parisLocalToDate(day, time).getTime(), latest)).toISOString();
  const future = (day: string, time: string) => parisLocalToDate(day, time).toISOString();
  const plus = (iso: string, minutes: number) =>
    new Date(Math.min(new Date(iso).getTime() + minutes * 60_000, latest)).toISOString();

  const monday = mondayOf(today);
  const elapsed = [0, 1, 2, 3, 4].map((d) => addDays(monday, d)).filter((d) => d <= today);
  const worked = elapsed.filter(isWorked);
  const weeks = [
    ...WEEKS.map((validated, i) => ({
      monday: addDays(monday, -7 * (WEEKS.length - i)),
      validated,
    })),
    { monday, validated: CURRENT_WEEK[worked.length] ?? 0 },
  ];
  const start = weeks[0]?.monday ?? monday;

  // Jour et heure de chaque validation : réparties sur les jours travaillés de la semaine.
  const validations = weeks.flatMap((w) => {
    const days = [0, 1, 2, 3, 4]
      .map((d) => addDays(w.monday, d))
      .filter((d) => isWorked(d) && d <= today);
    return Array.from({ length: w.validated }, (_, j) => {
      const day = days[Math.floor((j * days.length) / w.validated)] ?? w.monday;
      return past(day, pick(VALIDATION_TIMES, j));
    });
  });
  const total = validations.length;
  const verifying = 5;
  const drafting = 3;

  /** Envoi du dossier : sur place une fois sur trois, sinon plus tard dans la journée ou le lendemain. */
  const submitted = (rank: number, signedAt: string) =>
    plus(signedAt, rank % 3 === 0 ? 12 : 60 * (4 + (rank % 5) * 5));

  const names = companies(116 + 103 + OTHER_COUNT + FREE_COUNT, RESERVED);
  const recent = parsePicks(RECENT, 116);
  const stalled = parsePicks(STALLED, 300);

  const artisans: DemoArtisan[] = [];
  const addArtisan = (
    named: Named,
    rank: number,
    signed: { day: string; validatedAt: string | null },
    status: DemoArtisan["status"],
    missing: string[],
  ) => {
    const onTour = TOUR_RANKS.includes(rank);
    const signedDay = onTour ? onWorkday(signed.day) : notSunday(signed.day);
    const lag = onTour ? 0 : pick(VISIT_LAG, rank);
    const visitAt = past(notSunday(addDays(signedDay, -lag)), pick(VISIT_TIMES, rank));
    const signedAt = lag === 0 ? plus(visitAt, 14) : past(signedDay, pick(VISIT_TIMES, rank + 3));
    const { validatedAt } = signed;
    const code = (rank * 11) % 20;
    const plan: Plan = code < 8 ? "base" : code < 17 ? "premium" : "entreprise";
    const trialEnd = validatedAt ? trialEndAfterGoLive(new Date(validatedAt)) : null;
    const ended = trialEnd !== null && trialEnd.getTime() <= latest;
    const kept = (rank * 7) % 12 !== 5;
    const invisible = INVISIBLE.includes(rank);
    const sub = !validatedAt
      ? null
      : !ended
        ? "trialing"
        : !kept
          ? "canceled"
          : PAST_DUE.includes(rank)
            ? "past_due"
            : "active";
    // Plus venu depuis trois semaines : seulement chez ceux qui sont en ligne depuis plus longtemps.
    const quiet =
      validatedAt !== null &&
      rank % 31 === 7 &&
      validatedAt < parisLocalToDate(addDays(today, -40), "00:00").toISOString();
    const seen = addDays(today, quiet ? -(23 + (rank % 9)) : -(rank % 4));
    const joined = parisToday(new Date(signedAt));
    const lastSeen = seen < joined ? joined : seen;
    const endingSoon = trialEnd !== null && trialEnd.getTime() <= latest + 14 * 86_400_000;
    const attention: ArtisanAttention | null =
      status === "brouillon"
        ? "bloque"
        : status === "en_verification"
          ? "verification"
          : invisible
            ? "invisible"
            : sub === "past_due"
              ? "impaye"
              : sub === "trialing" && endingSoon
                ? "fin_essai"
                : quiet && sub !== "canceled"
                  ? "calme"
                  : null;
    artisans.push({
      ...named,
      id: id(2_000 + rank),
      rank,
      prospectId: id(5_000 + rank),
      siret: `0000${String(18_000 + rank).padStart(5, "0")}00012`,
      phone: `+3363998${String(1_000 + rank * 7).padStart(4, "0")}`,
      status,
      missing: invisible ? ["paiements"] : missing,
      visible: status === "valide" && !invisible && sub !== "canceled",
      attention,
      visitAt,
      preparedAt: lag === 0 && rank % 3 === 0 ? plus(visitAt, 6) : null,
      signedAt,
      submittedAt: status === "brouillon" ? null : submitted(rank, signedAt),
      validatedAt,
      plan: validatedAt ? plan : null,
      sub,
      trialEnd: trialEnd?.toISOString() ?? null,
      firstPaidAt: ended && kept ? plus(trialEnd.toISOString(), 8 * 60) : null,
      lastSeen,
      via: rank % 13 === 4 ? "pub" : rank % 17 === 6 ? "contact" : "code",
    });
  };

  for (let rank = 0; rank < total + verifying + drafting; rank++) {
    const named = (rank < 116 ? names[rank] : recent[rank - 116]) ?? (recent.at(-1) as Named);
    const validatedAt = validations[rank] ?? null;
    if (validatedAt) {
      const day = parisToday(new Date(validatedAt));
      addArtisan(
        named,
        rank,
        { day: addDays(day, -pick(SIGN_LAG, rank)), validatedAt },
        "valide",
        [],
      );
      continue;
    }
    // Les dossiers en route, du plus ancien au plus récent.
    const left = total + verifying + drafting - 1 - rank;
    const checking = rank < total + verifying;
    addArtisan(
      named,
      rank,
      { day: workday(today, -(ROUTE_AGE[left] ?? 0)), validatedAt: null },
      checking ? "en_verification" : "brouillon",
      checking ? [] : (DRAFT_MISSING[left] ?? []),
    );
  }
  stalled.forEach((named, i) => {
    const [age, missing] = STALLED_AT[i] ?? STALLED_AT[0];
    addArtisan(named, 900 + i, { day: workday(today, -age), validatedAt: null }, "brouillon", [
      ...missing,
    ]);
  });

  // Primes : à la validation, puis au premier paiement.
  const bonuses: Omit<DemoBonus, "paidAt">[] = artisans
    .flatMap((a) => [
      ...(a.validatedAt
        ? [
            {
              id: id(10_000 + a.rank),
              artisanId: a.id,
              artisan: a.nom,
              kind: "validation" as const,
              plan: null,
              cents: DEMO_BONUS.validation,
              at: a.validatedAt,
            },
          ]
        : []),
      ...(a.firstPaidAt && a.plan
        ? [
            {
              id: id(20_000 + a.rank),
              artisanId: a.id,
              artisan: a.nom,
              kind: "abonnement" as const,
              plan: a.plan,
              cents: DEMO_BONUS[a.plan],
              at: a.firstPaidAt,
            },
          ]
        : []),
    ])
    .sort((a, b) => a.at.localeCompare(b.at));

  // Relevés du 25, factures et virements (mêmes règles que la base et que `payoutDate`).
  const statements: Omit<DemoStatement, "lines">[] = [];
  const statementOf = new Map<string, string>();
  const numbers = new Map<string, number>();
  let periodStart = start;
  for (let month = start.slice(0, 7); month <= today.slice(0, 7);) {
    const end = `${month}-${STATEMENT_DAY}`;
    const issued = parisLocalToDate(end, "06:30");
    if (issued.getTime() <= latest && end >= periodStart) {
      const lines = bonuses.filter((b) => !statementOf.has(b.id) && b.at <= issued.toISOString());
      if (lines.length > 0) {
        const invoiceDay = isWorked(end) && weekdayOf(end) < 5 ? end : nextMonday(end);
        const invoiced = parisLocalToDate(invoiceDay, "18:40");
        const sent = invoiced.getTime() <= latest;
        const paid = parisLocalToDate(payoutDate(invoiceDay), "08:00");
        const year = invoiceDay.slice(0, 4);
        const n = (numbers.get(year) ?? 0) + 1;
        if (sent) numbers.set(year, n);
        const statement = {
          id: id(3_000 + statements.length),
          start: periodStart,
          end,
          issuedAt: issued.toISOString(),
          cents: lines.reduce((sum, b) => sum + b.cents, 0),
          number: `SK-${year}-${String(n).padStart(3, "0")}`,
          invoicedAt: sent ? invoiced.toISOString() : null,
          paidAt: sent && paid.getTime() <= latest ? paid.toISOString() : null,
        };
        statements.push(statement);
        for (const b of lines) statementOf.set(b.id, statement.id);
        periodStart = addDays(end, 1);
      }
    }
    month = addDays(`${month}-28`, 5).slice(0, 7);
  }
  const paidAt = new Map(statements.map((s) => [s.id, s.paidAt]));
  const settled: DemoBonus[] = bonuses.map((b) => ({
    ...b,
    paidAt: paidAt.get(statementOf.get(b.id) ?? "") ?? null,
  }));

  // Prospects : les inscrits, ceux du jour, les autres suivis, ceux des collègues, les libres.
  const prospects: DemoProspect[] = [];
  const addProspect = (
    n: number,
    named: Named,
    kind: DemoProspect["kind"],
    follow?: { status: FollowStatus; next: string | null; artisan?: DemoArtisan },
  ) => {
    const [, , lat, lon, dLat, dLon] = PLACES[named.place] ?? PLACES[0];
    // Suites de pas irrationnels : les points d'une commune se répartissent sans se superposer.
    const spread = (step: number) => {
      const u = ((n * step) % 1) * 2 - 1;
      return Math.sign(u) * Math.abs(u) ** 1.25;
    };
    const artisan = follow?.artisan ?? null;
    prospects.push({
      ...named,
      id: id(5_000 + n),
      siret: artisan?.siret ?? `0000${String(30_000 + n).padStart(5, "0")}00015`,
      kind,
      lat: Number((lat + spread(0.618034) * dLat).toFixed(5)),
      lon: Number((lon + spread(0.754878) * dLon).toFixed(5)),
      rge: "PCERWA".includes(named.trade) && (n * 7) % 5 === 1,
      created: `${1994 + ((n * 13) % 29)}-${String(1 + ((n * 5) % 12)).padStart(2, "0")}-${String(1 + ((n * 11) % 28)).padStart(2, "0")}`,
      staff: pick(["01", "00", "02", "01", "NN", "03", "01", "02", "00", "11"], n),
      address: `${3 + ((n * 17) % 88)} ${pick(STREETS, n * 3)}, ${PLACES[named.place]?.[1]} ${PLACES[named.place]?.[0]}`,
      phone: artisan?.phone.replace("+33", "0") ?? `046571${String(1_000 + n).padStart(4, "0")}`,
      status: follow?.status ?? null,
      next: follow?.next ?? null,
      notes: kind === "mine" && n % 3 === 0 ? pick(NOTES, n / 3) : null,
      reports: [],
      artisan,
    });
  };
  for (const a of artisans)
    addProspect(a.rank, a, "mine", { status: "demo_faite", next: null, artisan: a });
  const dayPlan: [FollowStatus, string][] = [
    ["rdv_pris", future(today, "09:30")],
    ["rdv_pris", future(today, "14:00")],
    ["rdv_pris", future(today, "17:30")],
    ["a_contacter", future(today, "11:00")],
    ["demo_faite", future(today, "12:15")],
    ["a_contacter", future(today, "17:00")],
    ["a_contacter", future(workday(today, -2), "10:00")],
    ["demo_faite", future(workday(today, -1), "16:00")],
  ];
  parsePicks(DAY, 400).forEach((named, i) => {
    const [status, next] = dayPlan[i] as [FollowStatus, string];
    addProspect(400 + i, named, "mine", { status, next });
  });

  // Les tournées se font dans une commune : les prospects vus ce jour-là y sont placés.
  const pool = names.slice(116, 116 + 103);
  const used = new Set<string>();
  const take = (tied: boolean) => {
    const found = pool.find((c) => !used.has(c.nom) && c.tied === tied);
    if (found) used.add(found.nom);
    return found;
  };
  const statuses = FOLLOWED.flatMap(([status, n]) => Array.from({ length: n }, () => status));
  const anchors = TOUR_RANKS.map((rank) => artisans.find((a) => a.rank === rank) as DemoArtisan);
  const followed: { named: Named; status: FollowStatus; tour: number }[] = [];
  statuses.forEach((status, i) => {
    // Un pas de 23 mélange les suites données : chaque tournée a ses oui, ses absents et ses non.
    const slot = (i * 23) % statuses.length;
    const tour = slot < anchors.length * TOUR_STOPS ? Math.floor(slot / TOUR_STOPS) : -1;
    const named = tour >= 0 ? take(false) : (take(true) ?? take(false));
    if (!named) return;
    const place = tour >= 0 ? (anchors[tour]?.place ?? named.place) : named.place;
    followed.push({ named: { ...named, place }, status, tour });
  });
  const seen: Record<FollowStatus, number> = {
    rdv_pris: 0,
    demo_faite: 0,
    a_contacter: 0,
    pas_interesse: 0,
  };
  followed.forEach(({ named, status }, i) => {
    const k = seen[status]++;
    const next =
      status === "rdv_pris"
        ? future(workday(today, 1 + Math.floor(k / 2)), pick(["09:00", "18:15", "08:15"], k))
        : status === "demo_faite" && k % 6 !== 5
          ? future(workday(today, 1 + k), pick(["10:00", "17:30", "12:15"], k))
          : status === "a_contacter" && k % 3 !== 2
            ? future(workday(today, 1 + Math.floor(k / 2)), pick(["17:15", "08:00", "11:30"], k))
            : null;
    addProspect(420 + i, named, "mine", { status, next });
  });
  names.slice(219, 219 + OTHER_COUNT).forEach((named, i) =>
    // Chez un collègue : son étape se voit, pas ses notes (ADR 0625).
    addProspect(600 + i, named, "other", {
      status: pick(["a_contacter", "demo_faite", "pas_interesse", "rdv_pris"] as const, i),
      next: null,
    }),
  );
  names.slice(219 + OTHER_COUNT).forEach((named, i) => addProspect(700 + i, named, "free"));

  // Tournées passées : l'inscrit du jour et les prospects vus autour de lui.
  const byArtisan = new Map(prospects.flatMap((p) => (p.artisan ? [[p.artisan.rank, p]] : [])));
  const visits = new Map<string, string>();
  const tours: DemoTour[] = anchors.map((anchor, j) => {
    const day = parisToday(new Date(anchor.visitAt));
    const first = byArtisan.get(anchor.rank) as DemoProspect;
    const group = [
      first,
      ...prospects.filter((_, k) => {
        const f = followed[k - artisans.length - dayPlan.length];
        return f?.tour === j;
      }),
    ];
    const from = {
      lat: Math.min(...group.map((p) => p.lat)) - 0.0004,
      lng: Math.min(...group.map((p) => p.lon)) - 0.0004,
    };
    const ordered = orderStops(
      from,
      group.map((p) => ({ lat: p.lat, lng: p.lon, p })),
    );
    let absent = 0;
    const stops = ordered.map(({ p }, k) => {
      const visitedAt = past(day, clock(8 * 60 + 5 + k * 17));
      visits.set(p.id, visitedAt);
      const outcome: TourOutcome =
        p.artisan || p.status === "rdv_pris" || p.status === "demo_faite"
          ? "interesse"
          : p.status === "pas_interesse"
            ? "pas_interesse"
            : absent++ % 2 === 0
              ? "absent"
              : "a_rappeler";
      return { prospect: p, outcome, visitedAt };
    });
    anchor.visitAt = visits.get(first.id) as string;
    anchor.signedAt = plus(anchor.visitAt, 14);
    anchor.submittedAt = submitted(anchor.rank, anchor.signedAt);
    if (anchor.preparedAt) anchor.preparedAt = plus(anchor.visitAt, 6);
    return {
      id: id(4_000 + j),
      startedAt: past(day, "08:00"),
      endedAt: past(day, clock(8 * 60 + 20 + stops.length * 17)),
      metiers: [...new Set(group.map((p) => TOUR_TRADE[p.trade] ?? "plombiers"))],
      // Les rues ne vont pas tout droit : un tiers de plus que le vol d'oiseau.
      meters: Math.round((routeMeters(from, ordered).total * 1.33) / 50) * 50,
      signups: artisans.filter((a) => parisToday(new Date(a.signedAt)) === day).length,
      stops,
    };
  });

  // Comptes rendus : la première rencontre, puis ce qui a suivi.
  let serial = 0;
  const report = (
    p: DemoProspect,
    kind: keyof typeof REPORTS,
    at: string,
    next: string | null,
  ): DemoReport => {
    const n = serial++;
    return {
      id: id(30_000 + n),
      summary: pick(REPORTS[kind], n + p.nom.length),
      interest: kind === "pas_interesse" ? "froid" : kind === "a_contacter" ? "tiede" : "chaud",
      objections:
        kind === "suivi" || kind === "a_contacter" || (kind === "inscrit" && n % 2 === 0)
          ? []
          : [pick(OBJECTIONS, n)],
      next_action_label: next,
      created_at: at,
    };
  };
  let index = 0;
  for (const p of prospects) {
    if (p.kind !== "mine") break;
    const a = p.artisan;
    if (a) {
      p.reports.push(report(p, "inscrit", plus(a.signedAt, 9), null));
      const followUp = a.validatedAt ? plus(a.validatedAt, (9 + (a.rank % 8)) * 1_440) : null;
      if (followUp && a.rank % 3 !== 1 && new Date(followUp).getTime() < latest) {
        p.reports.unshift(report(p, "suivi", followUp, null));
      }
      continue;
    }
    const k = index++;
    const met =
      visits.get(p.id) ?? past(workday(today, -(3 + ((k * 7) % 46))), pick(VISIT_TIMES, k));
    if (p.status === "a_contacter" || p.status === null) {
      p.reports.push(report(p, "a_contacter", met, "Rappeler"));
      continue;
    }
    p.reports.push(
      report(
        p,
        p.status,
        met,
        p.status === "rdv_pris"
          ? "Visite et démo"
          : p.status === "demo_faite"
            ? "Relancer pour l'inscription"
            : null,
      ),
    );
    if (p.status !== "pas_interesse" && k % 2 === 0) {
      const before = past(workday(parisToday(new Date(met)), -3), pick(VISIT_TIMES, k + 2));
      p.reports.push(report(p, "a_contacter", before, "Rappeler"));
    }
  }

  return {
    today,
    start,
    weeks,
    artisans,
    prospects,
    bonuses: settled,
    statements: statements.map((s) => ({
      ...s,
      lines: settled.filter((b) => statementOf.get(b.id) === s.id),
    })),
    tours: tours.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    hot: parsePicks(HOT, 500),
    prepared: parsePicks(PREPARED, 520),
  };
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function nextMonday(day: string): string {
  let next = addDays(mondayOf(day), 7);
  while (!isWorked(next)) next = addDays(next, 1);
  return next;
}

let cache: { today: string; at: number; portfolio: Portfolio } | null = null;

/** Le portefeuille du jour ; refait au changement de jour, et chaque demi-heure pour les faits du jour. */
export function demoPortfolio(now = new Date()): Portfolio {
  const today = parisToday(now);
  if (cache?.today === today && Math.abs(now.getTime() - cache.at) < 30 * 60_000) {
    return cache.portfolio;
  }
  const portfolio = build(today, now);
  cache = { today, at: now.getTime(), portfolio };
  return portfolio;
}

/** Nom affiché du métier et code APE d'une entreprise de la démo. */
export const tradeOf = (c: Named) => TRADES[c.trade];
export const placeOf = (c: Named) => {
  const [commune, codePostal, lat, lon] = PLACES[c.place] ?? PLACES[0];
  return { commune, codePostal, lat, lon };
};
