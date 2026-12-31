/**
 * « Mon solde » (F-498, ADR 0658) : l'argent de l'artisan chez Stripe, du paiement du client à sa
 * banque, et le contenu de chaque virement. Les paiements des chantiers sont faits directement sur
 * son compte (ADR 0011) : MENAO n'encaisse et ne garde rien. Fichier lu par les Edge Functions
 * connect-balance et payout-webhook. Montants en centimes, en euros seulement.
 */
import {
  connectBank,
  connectSchedule,
  type PayoutSchedule,
  type PayoutStatus,
} from "./connect-overview";
import { isPublicHoliday } from "./public-holidays";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const rows = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const cents = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) ? v : 0);
const isEur = (o: Obj) => o.currency === "eur";
const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
const dayOf = (seconds: unknown): string | null =>
  typeof seconds === "number" ? parisDay.format(new Date(seconds * 1000)) : null;

/** Ce qu'une ligne de virement représente pour l'artisan. */
export type BalanceLineKind = "paiement" | "remboursement" | "litige" | "retour" | "autre";

/** Mouvement d'un virement, avant d'y mettre le nom du client. */
export type BalanceMovement = {
  kind: BalanceLineKind;
  paymentIntent: string | null;
  amountCents: number;
};
export type PayoutContent = { movements: BalanceMovement[]; feesCents: number };

/** Paiement connu de MENAO : le client et le chantier derrière un paiement Stripe. */
export type KnownPayment = {
  paymentIntent: string;
  client: string | null;
  title: string | null;
  /** Acompte, démarrage, solde, situation… (enum public.payment_kind, ou « situation »). */
  tranche: string | null;
  chantierId: string | null;
};

export type BalanceLine = {
  kind: BalanceLineKind;
  client: string | null;
  title: string | null;
  tranche: string | null;
  chantierId: string | null;
  amountCents: number;
};

export type BalancePayout = {
  id: string;
  amountCents: number;
  arrivalDate: string;
  status: PayoutStatus;
  /** Virement lancé par l'artisan : Stripe ne dit pas quels paiements il contient. */
  automatic: boolean;
  /** Refusé : le compte bancaire est en cause (à changer), ou la banque a refusé. */
  refusal: "compte" | "banque" | null;
  /** Null : contenu inconnu (virement lancé à la main, ou lecture impossible). */
  lines: BalanceLine[] | null;
  feesCents: number;
};

export type ConnectBalance = {
  /** Payé par les clients, pas encore disponible chez Stripe. */
  pendingCents: number;
  /** Jour où le premier de ces paiements devient disponible. */
  pendingOn: string | null;
  /** D'autres suivent les jours d'après. */
  pendingMore: boolean;
  /** Disponible : part au prochain virement, ou quand l'artisan le demande. */
  availableCents: number;
  /** Déjà parti vers la banque. */
  onTheWayCents: number;
  arrivesOn: string | null;
  /** Montant du prochain virement attendu (celui de `arrivesOn`). */
  nextCents: number;
  payouts: BalancePayout[];
  /** Il reste des virements plus anciens : dernier identifiant lu. */
  nextCursor: string | null;
  /** Dernier virement refusé, tant qu'aucun autre n'est reparti depuis. */
  refused: { amountCents: number; refusal: "compte" | "banque" } | null;
  schedule: PayoutSchedule | null;
  bank: { name: string | null; last4: string; country: string | null } | null;
  /** Stripe attend une information avant de reprendre les virements. */
  payoutsEnabled: boolean;
  feesThisMonthCents: number;
};

const PAYOUT_STATUSES: readonly PayoutStatus[] = [
  "pending",
  "in_transit",
  "paid",
  "failed",
  "canceled",
];
const ON_THE_WAY: readonly PayoutStatus[] = ["pending", "in_transit"];

/** Refus dus au compte bancaire lui-même : l'artisan doit en donner un autre (codes Stripe). */
const ACCOUNT_FAILURES = new Set([
  "account_closed",
  "account_frozen",
  "bank_account_restricted",
  "bank_account_unusable",
  "bank_ownership_changed",
  "incorrect_account_holder_address",
  "incorrect_account_holder_name",
  "incorrect_account_holder_tax_id",
  "incorrect_account_type",
  "invalid_account_number",
  "invalid_account_number_length",
  "invalid_currency",
  "no_account",
  "unsupported_card",
]);

function payoutFromStripe(o: Obj): Omit<BalancePayout, "lines" | "feesCents"> | null {
  const arrivalDate = dayOf(o.arrival_date);
  const status = PAYOUT_STATUSES.find((s) => s === o.status);
  if (!isEur(o) || typeof o.id !== "string" || !arrivalDate || !status) return null;
  return {
    id: o.id,
    amountCents: cents(o.amount),
    arrivalDate,
    status,
    automatic: o.automatic === true,
    refusal:
      status !== "failed"
        ? null
        : ACCOUNT_FAILURES.has(String(o.failure_code))
          ? "compte"
          : "banque",
  };
}

/** Virements dont Stripe sait dire ce qu'ils contiennent. */
export function payoutsToOpen(payouts: unknown): string[] {
  return rows(payouts)
    .filter((o) => isEur(o) && o.automatic === true && typeof o.id === "string")
    .map((o) => o.id as string);
}

const KINDS: Record<string, BalanceLineKind> = {
  charge: "paiement",
  payment: "paiement",
  refund: "remboursement",
  payment_refund: "remboursement",
  payment_failure_refund: "remboursement",
  refund_failure: "remboursement",
  adjustment: "litige",
  payout_failure: "retour",
  payout_cancel: "retour",
};

/**
 * Contenu d'un virement : ses mouvements Stripe, sauf le virement lui-même. Les frais prélevés à
 * part (`stripe_fee`) rejoignent les frais : la somme des lignes moins les frais fait toujours le
 * montant versé.
 */
export function payoutContent(transactions: unknown): PayoutContent {
  const movements: BalanceMovement[] = [];
  let feesCents = 0;
  for (const tx of rows(transactions)) {
    if (!isEur(tx) || tx.type === "payout") continue;
    feesCents += cents(tx.fee);
    if (tx.type === "stripe_fee" || tx.type === "tax_fee") {
      feesCents -= cents(tx.amount);
      continue;
    }
    const intent = isObj(tx.source) ? tx.source.payment_intent : null;
    movements.push({
      kind: KINDS[String(tx.type)] ?? "autre",
      paymentIntent:
        typeof intent === "string"
          ? intent
          : isObj(intent) && typeof intent.id === "string"
            ? intent.id
            : null,
      amountCents: cents(tx.amount),
    });
  }
  return { movements, feesCents };
}

/** Met le client et le chantier sur chaque mouvement. */
export function balanceLines(
  content: PayoutContent,
  known: ReadonlyMap<string, KnownPayment>,
): BalanceLine[] {
  return content.movements.map(({ kind, paymentIntent, amountCents }) => {
    const payment = paymentIntent ? known.get(paymentIntent) : undefined;
    return {
      kind,
      client: payment?.client ?? null,
      title: payment?.title ?? null,
      tranche: payment?.tranche ?? null,
      chantierId: payment?.chantierId ?? null,
      amountCents,
    };
  });
}

/** Lit les réponses Stripe (solde, virements, compte, mouvements récents). */
export function connectBalanceFromStripe(input: {
  balance: unknown;
  payouts: unknown;
  /** Il reste des virements plus anciens (`has_more`). */
  morePayouts: boolean;
  account: unknown;
  /** Mouvements depuis `balanceSince` : frais du mois et paiements pas encore disponibles. */
  transactions: unknown;
  /** Début du mois à Paris, en secondes (parisMonthStart). */
  monthStart: number;
  contents: ReadonlyMap<string, PayoutContent>;
  known: ReadonlyMap<string, KnownPayment>;
}): ConnectBalance {
  const balance = isObj(input.balance) ? input.balance : {};
  const sum = (v: unknown) =>
    rows(v)
      .filter(isEur)
      .reduce((t, b) => t + cents(b.amount), 0);
  // Du plus récent au plus ancien, dans l'ordre de Stripe.
  const payouts = rows(input.payouts).flatMap((o): BalancePayout[] => {
    const payout = payoutFromStripe(o);
    if (!payout) return [];
    const content = input.contents.get(payout.id);
    return [
      {
        ...payout,
        lines: content ? balanceLines(content, input.known) : null,
        feesCents: content?.feesCents ?? 0,
      },
    ];
  });
  const going = payouts
    .filter((p) => ON_THE_WAY.includes(p.status))
    .sort((a, b) => a.arrivalDate.localeCompare(b.arrivalDate));
  const arrivesOn = going[0]?.arrivalDate ?? null;
  const transactions = rows(input.transactions).filter(isEur);
  const waiting = transactions
    .filter((tx) => tx.status === "pending" && cents(tx.net) > 0)
    .flatMap((tx) => dayOf(tx.available_on) ?? [])
    .sort();
  const last = payouts.find((p) => p.status !== "canceled");
  const lastRow = rows(input.payouts).at(-1);
  return {
    pendingCents: sum(balance.pending),
    pendingOn: waiting[0] ?? null,
    pendingMore: new Set(waiting).size > 1,
    availableCents: sum(balance.available),
    onTheWayCents: going.reduce((t, p) => t + p.amountCents, 0),
    arrivesOn,
    nextCents: going
      .filter((p) => p.arrivalDate === arrivesOn)
      .reduce((t, p) => t + p.amountCents, 0),
    payouts,
    nextCursor: input.morePayouts && typeof lastRow?.id === "string" ? lastRow.id : null,
    refused:
      last?.status === "failed" && last.refusal
        ? { amountCents: last.amountCents, refusal: last.refusal }
        : null,
    schedule: connectSchedule(input.account),
    bank: connectBank(input.account),
    payoutsEnabled: isObj(input.account) && input.account.payouts_enabled === true,
    feesThisMonthCents: payoutContent(
      transactions.filter((tx) => typeof tx.created === "number" && tx.created >= input.monthStart),
    ).feesCents,
  };
}

/**
 * Mouvements à lire : depuis le début du mois (frais), et trois semaines au moins, car un paiement
 * de la fin du mois précédent peut encore attendre.
 */
export function balanceSince(monthStart: number, now: Date): number {
  return Math.min(monthStart, Math.floor(now.getTime() / 1000) - 21 * 86_400);
}

/** « Mon solde » : tout ce qui est chez Stripe ou en route vers la banque. */
export function balanceTotalCents(
  b: Pick<ConnectBalance, "pendingCents" | "availableCents" | "onTheWayCents">,
): number {
  return b.pendingCents + b.availableCents + b.onTheWayCents;
}

/** Virements rangés par mois d'arrivée, du plus récent au plus ancien. */
export function payoutsByMonth(
  payouts: readonly BalancePayout[],
): { month: string; payouts: BalancePayout[] }[] {
  const months = new Map<string, BalancePayout[]>();
  for (const payout of [...payouts].sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate))) {
    const month = payout.arrivalDate.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), payout]);
  }
  return [...months].map(([month, list]) => ({ month, payouts: list }));
}

/**
 * Nom d'un virement dans la liste : le client s'il est seul, sinon le nombre de paiements et les
 * noms ; `null` quand son contenu est inconnu (l'écran dit alors « Virement »).
 */
export function payoutHeadline(
  payout: Pick<BalancePayout, "lines">,
): { count: number; clients: string[]; title: string | null } | null {
  const paid = (payout.lines ?? []).filter((l) => l.kind === "paiement");
  if (paid.length === 0) return null;
  const clients = [...new Set(paid.flatMap((l) => l.client ?? []))];
  const titles = [...new Set(paid.flatMap((l) => l.title ?? []))];
  return { count: paid.length, clients, title: titles.length === 1 ? (titles[0] ?? null) : null };
}

/** « Paul Mercier » → « Mercier », pour une liste de noms ; une société garde son nom entier. */
export function shortClient(name: string): string {
  const [first = "", last, ...more] = name.trim().split(/\s+/);
  return last && !more.length && !/^(SCI|SARL|SAS|SASU|EURL|SA|SNC|Ets)$/i.test(first)
    ? last
    : name.trim();
}

/** Ce qui va arriver à l'argent disponible. */
export type AvailableStep = "negatif" | "vide" | "arrete" | PayoutSchedule["interval"];
export function availableStep(
  b: Pick<ConnectBalance, "availableCents" | "payoutsEnabled" | "schedule">,
): AvailableStep {
  if (b.availableCents < 0) return "negatif";
  if (b.availableCents === 0) return "vide";
  if (!b.payoutsEnabled) return "arrete";
  return b.schedule?.interval ?? "daily";
}

/** Début lisible de l'IBAN : la clé est toujours 76 en France ; ailleurs, le pays seulement. */
export function maskedIban(bank: { last4: string; country: string | null }): string {
  const start = bank.country === "FR" ? "FR76" : (bank.country ?? "");
  return `${start} •••• •••• ${bank.last4}`.trim();
}

// ------------------------------------------------------------------ gérer ses virements

export const PAYOUT_INTERVALS = ["daily", "weekly", "monthly", "manual"] as const;
export type PayoutInterval = (typeof PAYOUT_INTERVALS)[number];

/** Rythme demandé : le lundi, ou le 1er du mois ; le jour déjà réglé chez Stripe est gardé. */
export function payoutScheduleParams(
  interval: unknown,
  current: PayoutSchedule | null,
): Record<string, string | number> | null {
  const wanted = PAYOUT_INTERVALS.find((i) => i === interval);
  if (!wanted) return null;
  if (wanted === "weekly") {
    return { interval: wanted, weekly_anchor: current?.weeklyAnchor ?? "monday" };
  }
  if (wanted === "monthly") {
    return { interval: wanted, monthly_anchor: current?.monthlyAnchor ?? 1 };
  }
  return { interval: wanted };
}

/**
 * Virement demandé : le montant que l'artisan a vu, jamais plus que ce qui est disponible. Null si
 * le solde a changé entre-temps : l'écran se met à jour, rien ne part.
 */
export function payoutRequestCents(requested: unknown, availableCents: number): number | null {
  const amount = cents(requested);
  return amount > 0 && amount <= availableCents ? amount : null;
}

// ------------------------------------------------------------------ alertes

export type PayoutMoment = "parti" | "arrive" | "refuse";
const MOMENTS: Record<string, PayoutMoment> = {
  "payout.created": "parti",
  "payout.paid": "arrive",
  "payout.failed": "refuse",
};
/** Événements Stripe écoutés par payout-webhook. */
export const PAYOUT_EVENTS = Object.keys(MOMENTS);

/**
 * Alerte à envoyer pour un événement Stripe et le virement relu ensuite. « Parti » ne se dit plus
 * d'un virement déjà arrivé, refusé ou annulé : Stripe n'envoie pas toujours dans l'ordre.
 */
export function payoutAlert(
  eventType: string,
  payout: unknown,
): {
  moment: PayoutMoment;
  payoutId: string;
  amountCents: number;
  arrivalDate: string;
  last4: string | null;
  automatic: boolean;
  refusal: "compte" | "banque" | null;
} | null {
  const moment = MOMENTS[eventType];
  const read = isObj(payout) ? payoutFromStripe(payout) : null;
  if (!moment || !read || !isObj(payout)) return null;
  if (moment === "parti" && !ON_THE_WAY.includes(read.status)) return null;
  if (moment === "arrive" && read.status !== "paid") return null;
  if (moment === "refuse" && read.status !== "failed") return null;
  const destination = payout.destination;
  return {
    moment,
    payoutId: read.id,
    amountCents: read.amountCents,
    arrivalDate: read.arrivalDate,
    last4: isObj(destination) && typeof destination.last4 === "string" ? destination.last4 : null,
    automatic: read.automatic,
    refusal: read.refusal,
  };
}

// ------------------------------------------------------------------ comptes de démonstration

/** Frais d'exemple : 1,5 % et 25 centimes, carte européenne chez Stripe. */
const demoFee = (amountCents: number) => Math.round(amountCents * 0.015) + 25;
const DAY_MS = 86_400_000;
const addDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
/** Le jour même, ou le jour ouvré suivant : aucune banque ne reçoit de virement un jour chômé. */
function workingDay(day: string): string {
  const closed = [0, 6].includes(new Date(day).getUTCDay()) || isPublicHoliday(day);
  return closed ? workingDay(addDays(day, 1)) : day;
}

/**
 * Solde des comptes de démonstration des commerciaux (F-478), dont le compte Stripe n'existe pas :
 * leurs propres paiements d'exemple, avec le délai réel (sept jours puis deux jours de banque).
 */
export function demoBalance(
  payments: readonly (KnownPayment & { amountCents: number; paidOn: string })[],
  today: string,
  schedule: PayoutSchedule | null = null,
): ConnectBalance {
  // Les deux derniers paiements restent toujours en chemin : l'un attend, l'autre arrive demain.
  const recent = [3, 8].map((days) => addDays(today, -days));
  const list = [...payments]
    .filter((p) => p.paidOn <= today)
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
    .map((p, i) => (recent[i] && p.paidOn < recent[i] ? { ...p, paidOn: recent[i] } : p));
  const net = (p: { amountCents: number }) => p.amountCents - demoFee(p.amountCents);
  const pending = list.filter((p) => addDays(p.paidOn, 7) > today);
  const groups = new Map<string, typeof list>();
  for (const p of list.filter((x) => !pending.includes(x))) {
    const arrival = workingDay(addDays(p.paidOn, 9));
    groups.set(arrival, [...(groups.get(arrival) ?? []), p]);
  }
  const payouts = [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([arrivalDate, paid]): BalancePayout => ({
      id: `demo-${arrivalDate}`,
      amountCents: paid.reduce((t, p) => t + net(p), 0),
      arrivalDate,
      status: arrivalDate > today ? "in_transit" : "paid",
      automatic: true,
      refusal: null,
      lines: paid.map((p) => ({
        kind: "paiement",
        client: p.client,
        title: p.title,
        tranche: p.tranche,
        chantierId: p.chantierId,
        amountCents: p.amountCents,
      })),
      feesCents: paid.reduce((t, p) => t + demoFee(p.amountCents), 0),
    }));
  const going = payouts.filter((p) => p.status === "in_transit").reverse();
  const soonest = pending.at(-1);
  return {
    pendingCents: pending.reduce((t, p) => t + net(p), 0),
    pendingOn: soonest ? addDays(soonest.paidOn, 7) : null,
    pendingMore: new Set(pending.map((p) => p.paidOn)).size > 1,
    availableCents: 0,
    onTheWayCents: going.reduce((t, p) => t + p.amountCents, 0),
    arrivesOn: going[0]?.arrivalDate ?? null,
    nextCents: going[0]?.amountCents ?? 0,
    payouts: payouts.slice(0, 10),
    nextCursor: null,
    refused: null,
    schedule: schedule ?? {
      interval: "daily",
      delayDays: 7,
      weeklyAnchor: null,
      monthlyAnchor: null,
    },
    bank: { name: "Banque d'exemple", last4: "4417", country: "FR" },
    payoutsEnabled: true,
    feesThisMonthCents: list
      .filter((p) => p.paidOn.slice(0, 7) === today.slice(0, 7))
      .reduce((t, p) => t + demoFee(p.amountCents), 0),
  };
}
