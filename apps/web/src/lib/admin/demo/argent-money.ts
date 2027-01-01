import { ALL_TEAM_RIGHTS } from "@menao/core";
import { parsePage } from "../follow-up";
import {
  PAYMENT_FILTERS,
  SUBSCRIPTION_FILTERS,
  parsePaymentFilter,
  parseSubscriptionFilter,
  type PaymentFilter,
  type SubscriptionFilter,
} from "../money";
import type { AdminViews } from "../views";
import type { AdminInput } from "../views/types";
import { DEMO_PLANS, daysSince, matchesQuery, pageOf, queryOf, stamp } from "./argent-common";
import { demoDossiers, demoRealDay } from "./artisans-dossiers";
import { suiviTechniqueDemo } from "./pilotage-suivi";
import { demoChantiers } from "./suivi-monde";
import { demoArtisans, demoAt, seeded, type DemoArtisan } from "./world";

/**
 * Argent de démonstration (ADR 0423) : paiements des chantiers fictifs du suivi, abonnements des
 * dossiers fictifs des artisans et recharges de minutes. Les colonnes vides de la base (date de
 * paiement d'un paiement en cours, fin d'un abonnement actif…) sont des chaînes vides : les types
 * générés des fonctions SQL ne connaissent pas null, et les écrans ne testent que « rempli ou
 * non ».
 */

const DAY_MINUTES = 24 * 60;

const DIRECTION = { role: "admin", rights: ALL_TEAM_RIGHTS } as const;

/** Notifications de service en échec : le compte de l'écran « Notifications » de démonstration. */
const webhookFailures = () =>
  suiviTechniqueDemo["technique-notifications"]?.({ search: {} }, DIRECTION).counts.echecs ?? 0;

// ---------------------------------------------------------------------------
// Paiements des chantiers
// ---------------------------------------------------------------------------

type PaymentsView = AdminViews["paiements"];
type PaymentRow = PaymentsView["rows"][number];
/** Ligne et de quoi chercher et dater : e-mail du client, minutes depuis le paiement ou la demande. */
type Payment = PaymentRow & { email: string; ago: number };

/**
 * Paiements de tous les chantiers fictifs (ceux que montre la fiche de chaque chantier), le plus
 * récent d'abord, avec le devis signé du chantier.
 */
function demoPayments(): Payment[] {
  return demoChantiers()
    .flatMap((chantier) => {
      const quote = chantier.quotes.find((q) => q.status === "signe") ?? chantier.quotes.at(-1);
      return chantier.payments.map((payment) => ({
        payment_id: payment.id,
        chantier_id: chantier.id,
        chantier: chantier.title,
        client: chantier.client.name,
        artisan_id: chantier.artisan.id,
        artisan: chantier.artisan.name,
        kind: payment.kind,
        devis: quote?.numero ?? "",
        paid_at: payment.paidAgo === null ? "" : demoAt(-payment.paidAgo),
        created_at: demoAt(-payment.createdAgo),
        amount_cents: payment.amountCents,
        status: payment.status,
        email: chantier.client.email,
        ago: payment.paidAgo ?? payment.createdAgo,
      }));
    })
    .sort((a, b) => a.ago - b.ago);
}

const PAYMENT_STATUSES: Record<PaymentFilter, readonly string[] | null> = {
  tous: null,
  payes: ["paye"],
  en_cours: ["en_attente", "en_cours"],
  echoues: ["echoue"],
  annules: ["annule"],
};

const inPaymentFilter = (row: PaymentRow, filter: PaymentFilter) =>
  PAYMENT_STATUSES[filter]?.includes(row.status) ?? true;

const sumCents = (rows: readonly { amount_cents: number }[]) =>
  rows.reduce((sum, row) => sum + row.amount_cents, 0);

/** Paiements des chantiers : liste, pastilles et chiffres calculés sur les mêmes lignes. */
export function demoPaymentsView({ search }: AdminInput): PaymentsView {
  const filter = parsePaymentFilter(search.file);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const all = demoPayments();
  const searched = all.filter((row) =>
    matchesQuery(query, [row.chantier, row.artisan, row.client, row.email, row.devis]),
  );
  const rows = searched.filter((row) => inPaymentFilter(row, filter));
  const paid = all.filter((row) => row.status === "paye");
  const paid30 = paid.filter((row) => row.ago <= 30 * DAY_MINUTES);
  const pending = all.filter((row) => inPaymentFilter(row, "en_cours"));
  return {
    filter,
    query,
    page,
    total: rows.length,
    summary: {
      payes_30j: paid30.length,
      payes_30j_cents: sumCents(paid30),
      payes_cents: sumCents(paid),
      en_cours: pending.length,
      en_cours_cents: sumCents(pending),
      echoues_7j: all.filter((row) => row.status === "echoue" && row.ago <= 7 * DAY_MINUTES).length,
    },
    webhookFailures: webhookFailures(),
    chips: PAYMENT_FILTERS.map((key) => ({
      key,
      count: searched.filter((row) => inPaymentFilter(row, key)).length,
    })),
    rows: pageOf(rows, page).map((row) => ({
      payment_id: row.payment_id,
      chantier_id: row.chantier_id,
      chantier: row.chantier,
      client: row.client,
      artisan_id: row.artisan_id,
      artisan: row.artisan,
      kind: row.kind,
      devis: row.devis,
      paid_at: row.paid_at,
      created_at: row.created_at,
      amount_cents: row.amount_cents,
      status: row.status,
    })),
  };
}

// ---------------------------------------------------------------------------
// Abonnements des artisans
// ---------------------------------------------------------------------------

type SubscriptionsView = AdminViews["abonnements"];
type SubscriptionRow = SubscriptionsView["rows"][number];
type Subscription = SubscriptionRow & { plan: DemoArtisan["plan"]; email: string };

/**
 * Un abonnement par dossier fictif qui en a un, le plus récent d'abord : les artisans validés du
 * monde commun (en essai ou payants) et les dossiers à part du groupe « artisans » (impayés,
 * résiliés, fin programmée, paiement initial non finalisé). Mêmes statuts et mêmes échéances que
 * la fiche de chaque artisan.
 */
function demoSubscriptions(): Subscription[] {
  return demoDossiers()
    .flatMap((d): Subscription[] => {
      const status = d.subscription;
      if (!status) return [];
      const { a } = d;
      // Résiliation programmée : l'artisan suspendu pour plaintes a demandé l'arrêt.
      const cancelling = d.suspensionReason === "plaintes";
      const situation =
        status === "past_due" || status === "unpaid"
          ? "impayes"
          : (status === "active" || status === "trialing") && cancelling
            ? "fin_programmee"
            : status === "active"
              ? "actifs"
              : status === "trialing"
                ? "essais"
                : status === "canceled"
                  ? "resilies"
                  : "autres";
      const trialEnd = status === "trialing" ? stamp(a.trialEnd, 9) : "";
      const ended = status === "canceled" || status === "unpaid";
      const periodEnd =
        status === "trialing"
          ? trialEnd
          : stamp(demoRealDay(ended ? -(3 + (a.n % 20)) : 3 + (a.n % 26)), 9);
      const plan = DEMO_PLANS[a.plan];
      return [
        {
          artisan_id: a.id,
          artisan: a.name,
          siret: a.siret,
          formule: plan.nom,
          prix_cents: plan.prixCents,
          situation,
          status,
          trial_end: trialEnd,
          current_period_end: periodEnd,
          ended_at: status === "canceled" ? periodEnd : "",
          created_at: d.createdAt,
          plan: a.plan,
          email: a.email,
        },
      ];
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const inSubscriptionFilter = (row: SubscriptionRow, filter: SubscriptionFilter) =>
  filter === "tous" || row.situation === filter;

const isPaying = (row: SubscriptionRow) => row.status === "active" || row.status === "past_due";
const isUnpaid = (row: SubscriptionRow) => row.status === "past_due" || row.status === "unpaid";
const sumPrices = (rows: readonly SubscriptionRow[]) =>
  rows.reduce((sum, row) => sum + row.prix_cents, 0);

/** Chiffres des abonnements, comme `admin_subscription_summary`, sur les lignes fictives. */
function subscriptionSummary(all: readonly Subscription[]): SubscriptionsView["summary"] {
  const paying = all.filter(isPaying);
  const trials = all.filter((row) => row.status === "trialing");
  const unpaid = all.filter(isUnpaid);
  // Résiliés depuis 30 jours ; « en cours il y a 30 jours » : souscrits avant, pas encore finis.
  const recent = (row: SubscriptionRow) => row.ended_at !== "" && daysSince(row.ended_at) <= 30;
  const old = (row: SubscriptionRow) => daysSince(row.created_at) > 30;
  const cancelled = all.filter((row) => row.status === "canceled" && recent(row));
  return {
    payants: paying.length,
    mrr_cents: sumPrices(paying),
    essais: trials.length,
    essais_cents: sumPrices(trials.filter((row) => row.situation === "essais")),
    impayes: unpaid.length,
    impayes_cents: sumPrices(unpaid),
    resilies_30j: cancelled.length,
    perdus_30j: cancelled.filter(old).length,
    en_cours_30j: all.filter(
      (row) => old(row) && row.status !== "incomplete" && (row.ended_at === "" || recent(row)),
    ).length,
    fin_programmee: all.filter((row) => row.situation === "fin_programmee").length,
    sans_formule: 0,
    formules: (["base", "premium", "entreprise"] as const).map((code) => {
      const ofPlan = all.filter((row) => row.plan === code);
      return {
        code,
        nom: DEMO_PLANS[code].nom,
        prix_cents: DEMO_PLANS[code].prixCents,
        payants: ofPlan.filter(isPaying).length,
        essais: ofPlan.filter((row) => row.status === "trialing").length,
        mrr_cents: sumPrices(ofPlan.filter(isPaying)),
      };
    }),
  };
}

/** Abonnements des artisans fictifs : liste, pastilles et chiffres sur les mêmes lignes. */
export function demoSubscriptionsView({ search }: AdminInput): SubscriptionsView {
  const filter = parseSubscriptionFilter(search.file);
  const query = queryOf(search);
  const page = parsePage(search.page);
  const all = demoSubscriptions();
  const searched = all.filter((row) =>
    matchesQuery(query, [row.artisan, row.siret, row.email, row.formule]),
  );
  const rows = searched.filter((row) => inSubscriptionFilter(row, filter));
  return {
    filter,
    query,
    page,
    total: rows.length,
    summary: subscriptionSummary(all),
    webhookFailures: webhookFailures(),
    chips: SUBSCRIPTION_FILTERS.map((key) => ({
      key,
      count: searched.filter((row) => inSubscriptionFilter(row, key)).length,
    })),
    rows: pageOf(rows, page).map((row) => ({
      artisan_id: row.artisan_id,
      artisan: row.artisan,
      siret: row.siret,
      formule: row.formule,
      prix_cents: row.prix_cents,
      situation: row.situation,
      status: row.status,
      trial_end: row.trial_end,
      current_period_end: row.current_period_end,
      ended_at: row.ended_at,
      created_at: row.created_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// Recharges de minutes
// ---------------------------------------------------------------------------

type TopUpsView = AdminViews["abonnements-recharges"];

/** Recharge de 100 minutes à 19 € HT (ADR 0233). */
const TOP_UP = { minutes: 100, cents: 1900 };

/**
 * Ce que les artisans utilisent de l'assistante dans le mois : ses questions dans toutes les
 * formules, la voix et le téléphone dès Premium (les trois quarts ont déjà reçu des appels) ;
 * au-delà de 90 minutes au téléphone, une recharge achetée, deux au-delà de 150.
 */
export function demoTopUpsView(): TopUpsView {
  const random = seeded(75);
  const usage = demoArtisans().map((a) => {
    const incluses = { base: 300, premium: 800, entreprise: 2000 }[a.plan] ?? 300;
    const calls = 3 + Math.floor(random() * 58);
    const phone = calls * (60 + Math.floor(random() * 140));
    const answers = a.plan !== "base" && random() < 0.75;
    const questions = Math.round(incluses * (0.03 + random() ** 3 * 0.95));
    const secondes_voix = a.plan === "base" ? 0 : Math.floor(random() * 5400);
    const secondes_telephone = answers ? phone : 0;
    // Même calcul que la base (app.assistant_costs).
    const cout_cents =
      questions * 3 + Math.ceil(secondes_voix / 60) * 7 + Math.ceil(secondes_telephone / 60) * 9;
    return {
      artisan_id: a.id,
      entreprise: a.name,
      formule: a.plan,
      questions,
      incluses,
      secondes_voix,
      secondes_telephone,
      cout_cents,
      eleve: cout_cents > (a.plan === "entreprise" ? 10000 : 3000),
    };
  });
  usage.sort((a, b) => Number(b.eleve) - Number(a.eleve) || b.cout_cents - a.cout_cents);
  const sold = usage.reduce(
    (count, { secondes_telephone: seconds }) =>
      count + (seconds > 9000 ? 2 : seconds > 5400 ? 1 : 0),
    0,
  );
  return {
    topUps: { count: sold, cents: sold * TOP_UP.cents, minutes: sold * TOP_UP.minutes },
    usageError: false,
    usage,
  };
}

// ---------------------------------------------------------------------------
// Factures de MENAO (lot F, ADR 0507)
// ---------------------------------------------------------------------------

type MenaoInvoicesView = AdminViews["abonnements-factures"];

/** Mois en cours (AAAA-MM), heure de Paris. */
const currentMonth = () =>
  new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date()).slice(0, 7);

/**
 * Factures Stripe du mois envoyées par Menao France : la plupart reçues puis encaissées, quelques
 * artisans sans plateforme, une à corriger ; côté reçues, deux fournisseurs.
 */
export function demoMenaoInvoicesView({ search }: AdminInput): MenaoInvoicesView {
  const random = seeded(123);
  const now = currentMonth();
  const month =
    typeof search.mois === "string" && /^\d{4}-\d{2}$/.test(search.mois) ? search.mois : now;
  const view = search.vue === "recues" ? "recues" : "envoyees";
  const months = Array.from({ length: 12 }, (_, i) => {
    const [y, m] = now.split("-").map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  });
  const sent = demoArtisans()
    .slice(0, 18)
    .map((a, i) => {
      const r = random();
      const state =
        i === 3 ? "en_correction" : r < 0.15 ? "sans_plateforme" : r < 0.75 ? "encaissee" : "recue";
      const cents = DEMO_PLANS[a.plan].prixCents * 1.2;
      return {
        id: `demo-fm-${i}`,
        avoir: false,
        numero: `MENAO-${month.replace("-", "")}-${String(i + 1).padStart(4, "0")}`,
        issued_on: `${month}-${String(1 + (i % 27)).padStart(2, "0")}`,
        total_ttc_cents: Math.round(cents),
        state,
        last_error: state === "en_correction" ? "siren" : null,
        retryable: state === "en_correction",
        artisan_id: a.id,
        client: a.name,
      };
    });
  const states = sent.map((s) => s.state);
  return {
    view,
    month,
    months,
    open: true,
    account: {
      company_name: "MENAO FRANCE",
      company_number: null,
      last_sync_at: new Date().toISOString(),
      last_error: null,
    },
    tiles: {
      sent: states.filter((s) => s === "encaissee" || s === "recue").length,
      cashed: states.filter((s) => s === "encaissee").length,
      noPlatform: states.filter((s) => s === "sans_plateforme").length,
      toFix: states.filter((s) => s === "en_correction").length,
    },
    sent: view === "envoyees" ? sent : [],
    received:
      view === "recues"
        ? [
            {
              id: "demo-fmr-1",
              is_credit_note: false,
              numero: "F-2026-0412",
              supplier_name: "Imprimerie du Port",
              issued_on: `${month}-04`,
              total_ttc_cents: 34800,
              status: "prise_en_charge",
              status_to_send: null,
              refusal_reason: null,
            },
            {
              id: "demo-fmr-2",
              is_credit_note: false,
              numero: "2026-118",
              supplier_name: "Cabinet comptable Riviera",
              issued_on: `${month}-10`,
              total_ttc_cents: 21600,
              status: "prise_en_charge",
              status_to_send: null,
              refusal_reason: null,
            },
          ]
        : [],
  };
}
