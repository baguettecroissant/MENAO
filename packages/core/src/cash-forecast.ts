/**
 * Trésorerie sur 90 jours (F-486, ADR 0647) : ce que l'entreprise a en banque, ce qui doit rentrer,
 * ce qui doit sortir, le jour où ça coince et quoi faire. Le solde et les charges viennent de
 * l'artisan, le reste de MENAO. Prudent : un paiement attendu est compté avec du retard, un vieil
 * impayé et un devis pas encore signé ne sont jamais comptés. Montants en centimes entiers TTC.
 */
import { addDays, daysBetween } from "./agenda";
import { formatEurosInput, parseEuros } from "./quote";

export const CASH_DAYS = 90;
/** Un client paie rarement le jour même. */
export const CASH_CLIENT_DELAY_DAYS = 10;
/** Au-delà, l'argent n'est plus compté : il faut d'abord aller le chercher. */
export const CASH_LOST_DAYS = 60;
/** Solde donné il y a plus longtemps : à redonner. */
export const CASH_STALE_DAYS = 30;
export const CASH_COSTS_MAX = 30;
export const CASH_LABEL_MAX = 60;

export const CASH_RHYTHMS = ["mois", "trimestre", "an", "une_fois"] as const;
export type CashRhythm = (typeof CASH_RHYTHMS)[number];
const MONTHS: Record<Exclude<CashRhythm, "une_fois">, number> = { mois: 1, trimestre: 3, an: 12 };

/** Loyer, salaires, URSSAF, assurance, TVA, crédit : `on` est la prochaine échéance. */
export type CashCost = { label: string; cents: number; rhythm: CashRhythm; on: string };

export type CashTranche =
  "acompte" | "demarrage" | "solde" | "situation" | "libre" | "acompte_avenant" | "retenue";

export type CashFacts = {
  /** Formule avec la comptabilité avancée. */
  included: boolean;
  balance: { cents: number; on: string } | null;
  costs: CashCost[];
  /** Reçu et payé depuis le jour du solde. */
  receivedCents: number;
  paidCents: number;
  /** Déjà demandé aux clients. */
  due: {
    chantierId: string | null;
    title: string;
    client: string | null;
    tranche: CashTranche;
    cents: number;
    since: string | null;
    dueOn: string | null;
  }[];
  /** Chantiers signés : ce qui sera demandé au démarrage et à la fin. */
  signed: {
    chantierId: string;
    title: string;
    client: string | null;
    startOn: string | null;
    endOn: string | null;
    startCents: number;
    balanceCents: number;
    /** Travaux finis, réception pas encore faite. */
    finished: boolean;
  }[];
  bills: {
    id: string;
    supplier: string;
    cents: number;
    dueOn: string | null;
    issuedOn: string | null;
  }[];
  quotes: { chantierId: string; title: string; client: string | null; cents: number }[];
};

export type CashMove = {
  on: string;
  /** Positif : ça rentre. */
  cents: number;
  kind: "client" | "fournisseur" | "charge";
  label: string;
  chantierId: string | null;
  /** Échéance déjà passée. */
  late: boolean;
};

export type CashAdvice = {
  kind: "relancer" | "receptionner" | "dater" | "etaler" | "signer" | "vieux";
  text: string;
  cents: number;
  chantierId: string | null;
  /** Question posée à l'assistante d'un toucher. */
  ask: string;
};

export type CashForecast = {
  today: string;
  until: string;
  startCents: number;
  endCents: number;
  /** Solde à la fin de chaque jour, d'aujourd'hui au dernier. */
  days: { on: string; cents: number }[];
  low: { on: string; cents: number };
  /** Premier jour sous zéro. */
  shortOn: string | null;
  /** « manque » : sous zéro ; « tendu » : moins d'un mois de charges ; « bon ». */
  tone: "bon" | "tendu" | "manque";
  inCents: number;
  outCents: number;
  moves: CashMove[];
  /** Un mois de charges, pour juger ce qui reste. */
  monthlyCostCents: number;
  /** Pas compté : chantiers signés sans date, vieux impayés, devis en attente. */
  undatedCents: number;
  oldCents: number;
  waitingCents: number;
  /** Vieilles factures fournisseurs jamais marquées payées : sans doute réglées, donc à vérifier. */
  oldBillsCents: number;
  /** Solde trop ancien. */
  stale: boolean;
  advice: CashAdvice[];
};

const WHAT: Record<CashTranche, string> = {
  acompte: "Acompte",
  demarrage: "Paiement au démarrage",
  solde: "Solde",
  situation: "Situation",
  libre: "Facture",
  acompte_avenant: "Acompte d'avenant",
  retenue: "Retenue de garantie",
};
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const said = (cents: number) => euros.format(Math.round(cents / 100));
const later = (a: string, b: string) => (a > b ? a : b);
const sum = (list: readonly { cents: number }[]) => list.reduce((s, x) => s + x.cents, 0);
const who = (x: { client: string | null; title: string }) => x.client?.trim() || x.title;

/** Le même jour `months` mois plus tard ; le 31 donne le dernier jour d'un mois plus court. */
function monthsLater(date: string, months: number): string {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Échéances d'une charge du lendemain de `today` à `until` ; une échéance passée est supposée réglée. */
export function cashCostDates(cost: CashCost, today: string, until: string): string[] {
  if (cost.rhythm === "une_fois") return cost.on > today && cost.on <= until ? [cost.on] : [];
  const dates: string[] = [];
  for (let i = 0; i < 600; i++) {
    const on = monthsLater(cost.on, i * MONTHS[cost.rhythm]);
    if (on > until) break;
    if (on > today) dates.push(on);
  }
  return dates;
}

/** Une charge ramenée au mois ; une dépense unique n'en fait pas partie. */
export const cashMonthlyCents = (costs: readonly CashCost[]) =>
  costs.reduce(
    (s, c) => s + (c.rhythm === "une_fois" ? 0 : Math.round(c.cents / MONTHS[c.rhythm])),
    0,
  );

/**
 * Ce qui devrait être sur le compte aujourd'hui : le solde donné, ce qui est rentré et sorti depuis,
 * et les charges tombées entre-temps. `null` sans solde.
 */
export function cashNowCents(facts: CashFacts, today: string): number | null {
  if (!facts.balance) return null;
  const since = facts.balance.on;
  const fallen = facts.costs.reduce(
    (s, c) => s + c.cents * cashCostDates(c, since, today).length,
    0,
  );
  return facts.balance.cents + facts.receivedCents - facts.paidCents - fallen;
}

/** `null` sans solde : rien ne se devine sur un compte en banque. */
export function cashForecast(
  facts: CashFacts,
  today: string,
  days = CASH_DAYS,
): CashForecast | null {
  const startCents = cashNowCents(facts, today);
  if (!facts.balance || startCents === null) return null;
  const until = addDays(today, days);
  const moves: CashMove[] = [];
  let undatedCents = 0;
  const undated: CashFacts["signed"] = [];
  const old: CashFacts["due"] = [];
  const lates: (CashFacts["due"][number] & { days: number })[] = [];

  for (const d of facts.due) {
    const from = d.dueOn ?? (d.since ? addDays(d.since, CASH_CLIENT_DELAY_DAYS) : today);
    const waited = daysBetween(from, today);
    if (waited > CASH_LOST_DAYS) {
      old.push(d);
      continue;
    }
    if (waited > 0) lates.push({ ...d, days: waited });
    moves.push({
      // En retard : une semaine de plus, le temps d'une relance.
      on: waited > 0 ? addDays(today, 7) : later(from, addDays(today, 1)),
      cents: d.cents,
      kind: "client",
      label: `${WHAT[d.tranche]}, ${who(d)}`,
      chantierId: d.chantierId,
      late: waited > 0,
    });
  }

  for (const c of facts.signed) {
    const move = (on: string, cents: number, tranche: CashTranche) => {
      if (cents <= 0) return;
      moves.push({
        on: later(addDays(on, CASH_CLIENT_DELAY_DAYS), addDays(today, 1)),
        cents,
        kind: "client",
        label: `${WHAT[tranche]}, ${who(c)}`,
        chantierId: c.chantierId,
        late: false,
      });
    };
    if (c.finished) {
      // La réception puis le paiement : rien n'est encore demandé.
      move(addDays(today, 7), c.startCents + c.balanceCents, "solde");
    } else if (!c.startOn) {
      if (c.startCents + c.balanceCents <= 0) continue;
      undatedCents += c.startCents + c.balanceCents;
      undated.push(c);
    } else {
      move(c.startOn, c.startCents, "demarrage");
      move(later(c.endOn ?? c.startOn, today), c.balanceCents, "solde");
    }
  }

  const oldBills: CashFacts["bills"] = [];
  for (const b of facts.bills) {
    const late = b.dueOn !== null && b.dueOn < today;
    // Sans échéance : trente jours, l'usage.
    const due = b.dueOn ?? addDays(b.issuedOn ?? today, 30);
    if (daysBetween(due, today) > CASH_LOST_DAYS) {
      oldBills.push(b);
      continue;
    }
    moves.push({
      on: later(due, addDays(today, 1)),
      cents: -b.cents,
      kind: "fournisseur",
      label: b.supplier,
      chantierId: null,
      late,
    });
  }
  for (const cost of facts.costs) {
    for (const on of cashCostDates(cost, today, until)) {
      moves.push({
        on,
        cents: -cost.cents,
        kind: "charge",
        label: cost.label,
        chantierId: null,
        late: false,
      });
    }
  }

  // Le même jour, ce qui sort passe avant ce qui rentre.
  const kept = moves
    .filter((m) => m.on <= until && m.cents !== 0)
    .sort((a, b) => a.on.localeCompare(b.on) || a.cents - b.cents);
  const byDay = new Map<string, number>();
  for (const m of kept) byDay.set(m.on, (byDay.get(m.on) ?? 0) + m.cents);
  let cents = startCents;
  const line = Array.from({ length: days + 1 }, (_, i) => {
    const on = addDays(today, i);
    cents += byDay.get(on) ?? 0;
    return { on, cents };
  });
  const low = line.reduce((min, d) => (d.cents < min.cents ? d : min));
  const shortOn = line.find((d) => d.cents < 0)?.on ?? null;
  const monthlyCostCents = cashMonthlyCents(facts.costs);
  const forecast: CashForecast = {
    today,
    until,
    startCents,
    endCents: cents,
    days: line,
    low,
    shortOn,
    tone: shortOn ? "manque" : low.cents < monthlyCostCents ? "tendu" : "bon",
    inCents: sum(kept.filter((m) => m.cents > 0)),
    outCents: -sum(kept.filter((m) => m.cents < 0)),
    moves: kept,
    monthlyCostCents,
    undatedCents,
    oldCents: sum(old),
    waitingCents: sum(facts.quotes),
    oldBillsCents: sum(oldBills),
    stale: daysBetween(facts.balance.on, today) > CASH_STALE_DAYS,
    advice: [],
  };
  return { ...forecast, advice: cashAdvice(facts, forecast, { lates, old, undated }) };
}

/** Quoi faire, le plus sûr d'abord. Tout va bien : seulement l'argent qui dort. */
function cashAdvice(
  facts: CashFacts,
  f: CashForecast,
  found: {
    lates: (CashFacts["due"][number] & { days: number })[];
    old: CashFacts["due"];
    undated: CashFacts["signed"];
  },
): CashAdvice[] {
  const advice: CashAdvice[] = [];
  const biggest = <T extends { cents: number }>(list: readonly T[]) =>
    [...list].sort((a, b) => b.cents - a.cents);
  for (const d of biggest(found.lates).slice(0, 2)) {
    advice.push({
      kind: "relancer",
      text: `Relancez ${who(d)} : ${said(d.cents)}, en retard de ${d.days} jour${d.days > 1 ? "s" : ""}`,
      cents: d.cents,
      chantierId: d.chantierId,
      ask: `Relance ${who(d)} pour son paiement de ${said(d.cents)} (« ${d.title} »).`,
    });
  }
  for (const c of facts.signed.filter((x) => x.finished && x.balanceCents > 0).slice(0, 2)) {
    advice.push({
      kind: "receptionner",
      text: `Faites la réception chez ${who(c)} : ${said(c.balanceCents)} à demander ensuite`,
      cents: c.balanceCents,
      chantierId: c.chantierId,
      ask: `Prépare un message à ${who(c)} pour convenir de la réception des travaux « ${c.title} ».`,
    });
  }
  for (const d of biggest(found.old).slice(0, 1)) {
    advice.push({
      kind: "vieux",
      text: `${said(d.cents)} dus par ${who(d)} depuis longtemps : je ne les compte plus`,
      cents: d.cents,
      chantierId: d.chantierId,
      ask: `Où en est le paiement de ${who(d)} pour « ${d.title} », et que puis-je faire ?`,
    });
  }
  const dated = biggest(
    found.undated.map((c) => ({ ...c, cents: c.startCents + c.balanceCents })),
  )[0];
  if (dated) {
    advice.push({
      kind: "dater",
      text: `Posez une date pour ${who(dated)} : ${said(dated.cents)} signés, pas encore comptés`,
      cents: dated.cents,
      chantierId: dated.chantierId,
      ask: `Trouve des jours pour les travaux de ${who(dated)} (« ${dated.title} »).`,
    });
  }
  // Ce qui ne sert qu'à passer un creux.
  if (f.tone !== "bon") {
    const before = f.shortOn ?? f.low.on;
    const bill = biggest(facts.bills.filter((b) => (b.dueOn ?? f.until) <= before))[0];
    if (bill) {
      advice.push({
        kind: "etaler",
        text: `Demandez à ${bill.supplier} de payer ${said(bill.cents)} en deux fois ou plus tard`,
        cents: bill.cents,
        chantierId: null,
        ask: `Écris-moi un message pour demander à ${bill.supplier} un délai de paiement sur ${said(bill.cents)}.`,
      });
    }
    const quote = biggest(facts.quotes)[0];
    if (quote) {
      advice.push({
        kind: "signer",
        text: `Relancez le devis de ${who(quote)} : ${said(quote.cents)} attendent une signature`,
        cents: quote.cents,
        chantierId: quote.chantierId,
        ask: `Relance ${who(quote)} pour son devis « ${quote.title} ».`,
      });
    }
  }
  return advice.slice(0, 4);
}

// ---------------------------------------------------------------------------
// Lecture et saisie
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {};
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(record) : []);
const int = (v: unknown) => {
  const n = typeof v === "string" && v ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 0;
};
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const day = (v: unknown) => {
  const s = text(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

/** `null` : compte sans droit sur l'argent, ou base pas encore à jour. */
export function parseCashFacts(raw: unknown): CashFacts | null {
  const r = record(raw);
  if (!("inclus" in r)) return null;
  const on = day(r.solde_le);
  return {
    included: r.inclus === true,
    balance: on ? { cents: int(r.solde_cents), on } : null,
    costs: list(r.charges).flatMap((c) => {
      const rhythm = CASH_RHYTHMS.find((x) => x === c.rythme);
      const label = text(c.libelle);
      const next = day(c.le);
      return rhythm && label && next && int(c.montant_cents) > 0
        ? [{ label, cents: int(c.montant_cents), rhythm, on: next }]
        : [];
    }),
    receivedCents: int(r.recu_cents),
    paidCents: int(r.paye_cents),
    due: list(r.a_encaisser).flatMap((d) => {
      const tranche = (Object.keys(WHAT) as CashTranche[]).find((t) => t === d.tranche);
      return tranche && int(d.montant_cents) > 0
        ? [
            {
              chantierId: text(d.chantier_id) ?? text(d.situation_chantier_id),
              title: text(d.chantier) ?? "Facture",
              client: text(d.client),
              tranche,
              cents: int(d.montant_cents),
              since: day(d.depuis),
              dueOn: day(d.echeance),
            },
          ]
        : [];
    }),
    signed: list(r.signes).flatMap((c) => {
      const id = text(c.chantier_id);
      return id
        ? [
            {
              chantierId: id,
              title: text(c.chantier) ?? "Chantier",
              client: text(c.client),
              startOn: day(c.debut),
              endOn: day(c.fin),
              startCents: Math.max(0, int(c.demarrage_cents)),
              balanceCents: Math.max(0, int(c.solde_cents)),
              finished: c.termine === true,
            },
          ]
        : [];
    }),
    bills: list(r.fournisseurs).flatMap((b) => {
      const id = text(b.id);
      return id && int(b.montant_cents) > 0
        ? [
            {
              id,
              supplier: text(b.fournisseur) ?? "Fournisseur",
              cents: int(b.montant_cents),
              dueOn: day(b.echeance),
              issuedOn: day(b.le),
            },
          ]
        : [];
    }),
    quotes: list(r.devis).flatMap((q) => {
      const id = text(q.chantier_id);
      return id && int(q.montant_cents) > 0
        ? [
            {
              chantierId: id,
              title: text(q.chantier) ?? "Devis",
              client: text(q.client),
              cents: int(q.montant_cents),
            },
          ]
        : [];
    }),
  };
}

/** Charges proposées au départ : l'artisan garde celles qui le concernent. */
export const CASH_SUGGESTED: readonly { label: string; rhythm: CashRhythm }[] = [
  { label: "Loyer", rhythm: "mois" },
  { label: "Salaires", rhythm: "mois" },
  { label: "Votre rémunération", rhythm: "mois" },
  { label: "URSSAF", rhythm: "mois" },
  { label: "TVA", rhythm: "trimestre" },
  { label: "Assurances", rhythm: "mois" },
  { label: "Crédit", rhythm: "mois" },
];

export type CashInputError = "solde" | "libelle" | "montant" | "date" | "nombre";
/** Mêmes contrôles qu'en base. */
export function cashInputError(
  balanceCents: number,
  costs: readonly CashCost[],
): CashInputError | null {
  if (!Number.isInteger(balanceCents) || Math.abs(balanceCents) > 1_000_000_000) return "solde";
  if (costs.length > CASH_COSTS_MAX) return "nombre";
  for (const c of costs) {
    if (!c.label.trim() || c.label.trim().length > CASH_LABEL_MAX) return "libelle";
    if (!Number.isInteger(c.cents) || c.cents <= 0 || c.cents > 1_000_000_000) return "montant";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.on)) return "date";
  }
  return null;
}

// Saisie, la même sur le site et dans l'application.

/** Une charge en cours de saisie. */
export type CashDraft = {
  key: number;
  label: string;
  amount: string;
  rhythm: CashRhythm;
  on: string;
};
const amountText = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : formatEurosInput(cents);

/** Un compte peut être à découvert : « -350 ». */
export function parseCashBalance(text: string): number | null {
  const minus = /^\s*[-−]/.test(text);
  const cents = parseEuros(text.replace(/^\s*[-−]?\s*/, ""));
  return cents === null ? null : minus ? -cents : cents;
}

/** Ce qui est déjà connu, prêt à corriger ; le solde tient compte de ce qui a bougé depuis. */
export function cashDrafts(
  facts: CashFacts,
  today: string,
): { balance: string; costs: CashDraft[] } {
  const now = cashNowCents(facts, today);
  return {
    balance: now === null ? "" : amountText(now),
    costs: facts.costs.map((c, key) => ({
      key,
      label: c.label,
      amount: amountText(c.cents),
      rhythm: c.rhythm,
      on: c.on,
    })),
  };
}

/** Nouvelle charge, au 5 du mois suivant : la plupart tombent en début de mois. */
export function newCashDraft(
  list: readonly CashDraft[],
  today: string,
  label = "",
  rhythm: CashRhythm = "mois",
): CashDraft {
  return {
    key: Math.max(-1, ...list.map((c) => c.key)) + 1,
    label,
    amount: "",
    rhythm,
    on: `${monthsLater(today, 1).slice(0, 7)}-05`,
  };
}

/** La saisie relue ; une charge laissée sans montant ne bloque rien et n'est pas gardée. */
export function readCashDrafts(
  balance: string,
  drafts: readonly CashDraft[],
): { balanceCents: number; costs: CashCost[] } | { error: CashInputError } {
  const balanceCents = parseCashBalance(balance);
  if (balanceCents === null) return { error: "solde" };
  const costs = drafts
    .filter((c) => c.amount.trim())
    .map((c) => ({
      label: c.label.trim(),
      cents: parseEuros(c.amount) ?? 0,
      rhythm: c.rhythm,
      on: c.on,
    }));
  const error = cashInputError(balanceCents, costs);
  return error ? { error } : { balanceCents, costs };
}

/** Charges telles que `save_my_cash` les attend. */
export const cashCostsPayload = (costs: readonly CashCost[]) =>
  costs.map((c) => ({
    libelle: c.label,
    montant_cents: c.cents,
    rythme: c.rhythm,
    le: c.on,
  }));
