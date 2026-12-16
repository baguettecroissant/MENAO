/**
 * « Paiements du chantier » (lot 112 F2, maquette P112F2Acompte) : une ligne par paiement du
 * chantier — acompte du devis, démarrage, situations, acomptes d'avenant, solde avec les avenants
 * compris —, chacune payée, demandée ou à venir, avec le numéro de sa facture. Données lues par
 * `chantier_money_summary` (F-297) : le reste à facturer vient de `app.quote_balance` (règle 5 : total
 * − tout ce qui est déjà payé ou facturé, seule source) ; le solde affiché en est la part qui n'est
 * pas demandée à part (acompte, démarrage, acomptes d'avenant pas encore réglés).
 * Retenue de garantie (lot 114, ADR 0492) : situations et solde nets de leur retenue, et une ligne
 * « retenue » à part, à venir jusqu'à ce que l'artisan la réclame (jamais un impayé).
 */
import { trancheDue } from "./schedule-status";
import { CHANTIER_STATUSES, type ChantierStatus } from "./chantier-state";
import { parseRetention, type RetentionView } from "./retention";

export type ChantierPaymentKind =
  "acompte" | "demarrage" | "situation" | "acompte_avenant" | "solde" | "retenue";
export type ChantierPaymentState = "paye" | "demande" | "a_venir";

export type ChantierPaymentLine = {
  key: string;
  kind: ChantierPaymentKind;
  state: ChantierPaymentState;
  amountCents: number;
  /** Date du paiement (payé) ou de la demande (demandé) ; null si inconnue ou à venir. */
  date: string | null;
  /** Numéro de la facture du paiement (ou de la situation). */
  invoiceNumero: string | null;
  situationNumber?: number;
  amendmentNumber?: number;
  /** Solde : numéros des avenants signés compris. */
  amendmentNumbers?: number[];
  /** Retenue : date de libération (AAAA-MM-JJ), si la réception est connue. */
  releaseOn?: string | null;
  /** Retenue bloquée par une réserve du client. */
  blocked?: boolean;
};

export type ChantierPaymentsInput = {
  status: ChantierStatus;
  /** Reste à facturer au solde (`app.quote_balance`, jamais négatif). */
  balanceCents: number;
  quoteTotalTtcCents: number;
  quoteSignedAt: string | null;
  /** Début des travaux (démarrage demandé). */
  startedAt: string | null;
  /** Réception des travaux (solde demandé). */
  receivedAt: string | null;
  /** Échéancier enregistré du devis signé. */
  schedule: readonly { trigger: string; amount_cents?: number }[];
  /** Avenants signés. `depositCents` : acompte demandé à la signature (0 : tout au solde). */
  amendments: readonly {
    id: string;
    number: number;
    totalTtcCents: number;
    depositCents: number;
    signedAt: string | null;
  }[];
  /** Paiements du devis signé. */
  payments: readonly {
    id: string;
    kind: string;
    status: string;
    amountCents: number;
    paidAt: string | null;
    amendmentId: string | null;
  }[];
  /** Factures du devis signé. */
  invoices: readonly {
    id: string;
    kind: string;
    numero: string;
    issuedOn: string;
    totalTtcCents: number;
    paidOn: string | null;
    paymentId: string | null;
    amendmentId: string | null;
    creditedInvoiceId: string | null;
    situationNumber: number | null;
    /** Retenue de garantie figée sur la facture (situation, solde). */
    retentionCents?: number;
  }[];
  /** Retenue de garantie du devis signé (lot 114) ; absente ou null sans option. */
  retention?: RetentionView;
};

export type ChantierPayments = {
  /** Devis signé (TTC). */
  quoteTotalCents: number;
  /** Avenants signés (TTC, négatif si les moins-values l'emportent). */
  amendmentsTotalCents: number;
  /** Devis signé + avenants signés (TTC). */
  totalCents: number;
  amendmentCount: number;
  /** Somme des lignes payées. */
  collectedCents: number;
  /** Reste à facturer au solde (`app.quote_balance`), hors situations déjà émises. */
  balanceCents: number;
  /** Retenue de garantie pas encore due (ni réclamée ni payée, ou bloquée). */
  heldCents: number;
  lines: ChantierPaymentLine[];
};

/** Statuts où l'acompte d'un avenant se paie encore (`app.amendment_deposit_open`). */
const AMENDMENT_DEPOSIT_OPEN: readonly ChantierStatus[] = [
  "devis_signe",
  "acompte_paye",
  "planifie",
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
];

/** Avant le début des travaux : le paiement au démarrage est à venir. */
const BEFORE_START: readonly ChantierStatus[] = ["devis_signe", "acompte_paye", "planifie"];

export function chantierPayments(input: ChantierPaymentsInput): ChantierPayments {
  const paid = input.payments.filter((p) => p.status === "paye");
  const invoiceOf = (paymentId: string) =>
    input.invoices.find((i) => i.paymentId === paymentId)?.numero ?? null;
  const trancheCents = (trigger: string) =>
    input.schedule
      .filter((s) => s.trigger === trigger)
      .reduce((sum, s) => sum + (s.amount_cents ?? 0), 0);

  const lines: ChantierPaymentLine[] = [];
  const pending: ChantierPaymentLine[] = [];

  // Acompte du devis, puis paiement au démarrage (tranches de l'échéancier).
  for (const [kind, trigger] of [
    ["acompte", "signature"],
    ["demarrage", "demarrage"],
  ] as const) {
    const amount = trancheCents(trigger);
    const payment = paid.find((p) => p.kind === kind);
    if (payment) {
      lines.push({
        key: kind,
        kind,
        state: "paye",
        amountCents: payment.amountCents,
        date: payment.paidAt,
        invoiceNumero: invoiceOf(payment.id),
      });
      continue;
    }
    if (amount <= 0) continue;
    const due = trancheDue(trigger, input.status);
    // Pas réglé à la réception : compris dans le solde.
    if (!due && !(kind === "demarrage" && BEFORE_START.includes(input.status))) continue;
    const line: ChantierPaymentLine = {
      key: kind,
      kind,
      state: due ? "demande" : "a_venir",
      amountCents: amount,
      date: due ? (kind === "acompte" ? input.quoteSignedAt : input.startedAt) : null,
      invoiceNumero: null,
    };
    lines.push(line);
    pending.push(line);
  }

  // Situations (sauf celles annulées par un avoir) et acomptes d'avenant, dans l'ordre des dates.
  const middle: { sortKey: string; line: ChantierPaymentLine }[] = [];
  for (const s of input.invoices.filter((i) => i.kind === "situation")) {
    // Pas encore réglée : nette des avoirs qui la créditent (avoir commercial ou de trop-perçu).
    const credited = input.invoices
      .filter((i) => i.kind === "avoir" && i.creditedInvoiceId === s.id)
      .reduce((sum, i) => sum + i.totalTtcCents, 0);
    // Retenue de garantie (lot 114) : jamais demandée avec la situation.
    const retention = s.retentionCents ?? 0;
    const amount = s.paidOn ? s.totalTtcCents - retention : s.totalTtcCents - credited - retention;
    if (amount <= 0) continue;
    middle.push({
      sortKey: s.issuedOn,
      line: {
        key: `situation:${s.id}`,
        kind: "situation",
        state: s.paidOn ? "paye" : "demande",
        amountCents: amount,
        date: s.paidOn ?? s.issuedOn,
        invoiceNumero: s.numero,
        situationNumber: s.situationNumber ?? undefined,
      },
    });
  }
  for (const a of input.amendments) {
    if (a.depositCents <= 0) continue;
    const payment = paid.find((p) => p.kind === "acompte_avenant" && p.amendmentId === a.id);
    if (payment) {
      middle.push({
        sortKey: a.signedAt ?? payment.paidAt ?? "",
        line: {
          key: `avenant:${a.id}`,
          kind: "acompte_avenant",
          state: "paye",
          amountCents: payment.amountCents,
          date: payment.paidAt,
          invoiceNumero: invoiceOf(payment.id),
          amendmentNumber: a.number,
        },
      });
      continue;
    }
    // Pas réglé à la réception : compris dans le solde.
    if (!AMENDMENT_DEPOSIT_OPEN.includes(input.status)) continue;
    const line: ChantierPaymentLine = {
      key: `avenant:${a.id}`,
      kind: "acompte_avenant",
      state: "demande",
      amountCents: a.depositCents,
      date: a.signedAt,
      invoiceNumero: null,
      amendmentNumber: a.number,
    };
    middle.push({ sortKey: a.signedAt ?? "", line });
    pending.push(line);
  }
  middle.sort((x, y) => x.sortKey.localeCompare(y.sortKey));
  lines.push(...middle.map((m) => m.line));

  // Solde : reste à payer (app.quote_balance), moins ce qui est encore demandé à part.
  const totalCents = input.amendments.reduce(
    (sum, a) => sum + a.totalTtcCents,
    input.quoteTotalTtcCents,
  );
  const balance = Math.max(0, input.balanceCents);
  const amendmentNumbers = input.amendments.map((a) => a.number).sort((x, y) => x - y);
  const soldePayment = paid.find((p) => p.kind === "solde");
  const retention = input.retention?.mode === "retenue" ? input.retention : null;
  lines.push(
    soldePayment
      ? {
          key: "solde",
          kind: "solde",
          state: "paye",
          amountCents: soldePayment.amountCents,
          date: soldePayment.paidAt,
          invoiceNumero: invoiceOf(soldePayment.id),
          amendmentNumbers,
        }
      : {
          key: "solde",
          kind: "solde",
          state:
            input.status === "cloture"
              ? "paye"
              : input.status === "receptionne"
                ? "demande"
                : "a_venir",
          amountCents: Math.max(
            0,
            balance -
              pending.reduce((sum, l) => sum + l.amountCents, 0) -
              (retention?.balanceRetentionCents ?? 0),
          ),
          date: input.status === "receptionne" ? input.receivedAt : null,
          invoiceNumero: null,
          amendmentNumbers,
        },
  );

  // Retenue de garantie : à part, à venir tant qu'elle n'est pas réclamée (ou bloquée).
  let heldCents = 0;
  if (retention && retention.totalCents > 0) {
    const retentionPayment = paid.find((p) => p.kind === "retenue");
    const state = retentionPayment
      ? "paye"
      : retention.state === "reclamee"
        ? "demande"
        : "a_venir";
    if (state === "a_venir") heldCents = retention.totalCents;
    lines.push({
      key: "retenue",
      kind: "retenue",
      state,
      amountCents: retentionPayment ? retentionPayment.amountCents : retention.totalCents,
      date: retentionPayment
        ? retentionPayment.paidAt
        : state === "demande"
          ? retention.claimedAt
          : retention.releaseOn,
      invoiceNumero: null,
      releaseOn: retention.releaseOn,
      blocked: retention.state === "bloquee",
    });
  }

  return {
    quoteTotalCents: input.quoteTotalTtcCents,
    amendmentsTotalCents: totalCents - input.quoteTotalTtcCents,
    totalCents,
    amendmentCount: input.amendments.length,
    balanceCents: balance,
    heldCents,
    collectedCents: lines
      .filter((l) => l.state === "paye")
      .reduce((sum, l) => sum + l.amountCents, 0),
    lines,
  };
}

/** Résumé lu par `chantier_money_summary` / `client_chantier_money_summary` (F-297). */
export type ChantierMoneySummary = ChantierPaymentsInput & {
  chantierId: string;
  quoteId: string;
  quoteNumero: string | null;
};

const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const int = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0;

/** Lecture prudente de la réponse de la base ; null sans devis signé ou réponse invalide. */
export function parseChantierMoneySummary(value: unknown): ChantierMoneySummary | null {
  const r = obj(value);
  const chantierId = str(r.chantier_id);
  const quoteId = str(r.quote_id);
  const status = CHANTIER_STATUSES.find((s) => s === r.status);
  if (!chantierId || !quoteId || !status) return null;
  return {
    chantierId,
    quoteId,
    quoteNumero: str(r.quote_numero),
    retention: parseRetention(r.retention),
    status,
    balanceCents: int(r.balance_cents),
    quoteTotalTtcCents: int(r.quote_total_cents),
    quoteSignedAt: str(r.quote_signed_at),
    startedAt: str(r.started_at),
    receivedAt: str(r.received_at),
    schedule: arr(r.schedule).map((s) => ({
      trigger: str(s.trigger) ?? "",
      amount_cents: int(s.amount_cents),
    })),
    amendments: arr(r.amendments).flatMap((a) => {
      const id = str(a.id);
      return id
        ? [
            {
              id,
              number: int(a.number),
              totalTtcCents: int(a.total_ttc_cents),
              depositCents: int(a.deposit_cents),
              signedAt: str(a.signed_at),
            },
          ]
        : [];
    }),
    payments: arr(r.payments).flatMap((p) => {
      const id = str(p.id);
      return id
        ? [
            {
              id,
              kind: str(p.kind) ?? "",
              status: str(p.status) ?? "",
              amountCents: int(p.amount_cents),
              paidAt: str(p.paid_at),
              amendmentId: str(p.amendment_id),
            },
          ]
        : [];
    }),
    invoices: arr(r.invoices).flatMap((i) => {
      const id = str(i.id);
      return id
        ? [
            {
              id,
              kind: str(i.kind) ?? "",
              numero: str(i.numero) ?? "",
              issuedOn: str(i.issued_on) ?? "",
              totalTtcCents: int(i.total_ttc_cents),
              paidOn: str(i.paid_on),
              paymentId: str(i.payment_id),
              amendmentId: str(i.amendment_id),
              creditedInvoiceId: str(i.credited_invoice_id),
              situationNumber: typeof i.situation_number === "number" ? i.situation_number : null,
              retentionCents: int(i.retention_cents),
            },
          ]
        : [];
    }),
  };
}
