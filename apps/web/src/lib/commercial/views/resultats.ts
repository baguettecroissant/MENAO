import "server-only";
import {
  challengeProgress,
  commercialInvoiceTotals,
  commercialMoneyTodo,
  invoiceNumber,
  parisToday,
  parseWeeklyTips,
  payoutDate,
  suggestedInvoicePrefix,
  zoneCoverage,
  zoneTargets,
  type Scorecard,
} from "@menao/core";
import { z } from "zod";
import type { BillingValues } from "@/components/commercial/gains/billing-form";
import { statementMonth } from "@/components/commercial/gains/statement-document";
import { getGains, getStatement, parisDay } from "../gains";
import { demoOnboarding, getOnboarding } from "../onboarding";
import { getCommercialPace } from "../pace";
import { parseChallenge } from "../team";
import { readGuestbook } from "./livre";
import type { CommercialLoader, CommercialParam, CommercialSpace } from "./types";

/**
 * Vues du groupe « resultats » de l'espace commercial (navigation sans serveur, ADR 0418) : mes
 * gains, primes à venir, relevé du mois, facturation, défi d'équipe et bilan du lundi. Mêmes
 * lectures que les anciennes pages ; les messages d'accès (fiche absente, compte suspendu) sont
 * dans la vue, l'écran les affiche.
 */

// Résultats du commercial (commercial_results, F-65 lot 3, ADR 0207). Réglages nuls : pas décidés.
const n = z.number().int().nonnegative();
const resultsSchema = z.object({
  signups: n,
  validated: n,
  subscribed: n,
  signups_month: n,
  validated_month: n,
  subscribed_month: n,
  by_month: z.array(z.object({ month: z.string(), signups: n, validated: n, subscribed: n })),
  pipeline: z.object({
    followed: n,
    a_contacter: n,
    rdv_pris: n,
    demo_faite: n,
    pas_interesse: n,
  }),
  bonuses: z.object({ pending: n, validated_cents: n, paid_cents: n }),
  prime_validation_centimes: n.nullable(),
  prime_abonnement_centimes: n.nullable(),
  // Primes d'abonnement des offres 350 € et 950 € (ADR 0366, prix de l'ADR 0393) ; absentes avant la migration.
  prime_abonnement_premium_centimes: n.nullable().optional(),
  prime_abonnement_entreprise_centimes: n.nullable().optional(),
  objectif_valides_mois: n.nullable(),
});

const reviewSchema = z.object({
  week_start: z.string(),
  tips: z.unknown(),
  stats: z.record(z.string(), z.number()).catch({}),
  feedback: z.string().nullable(),
});

/**
 * « Gains » (F-65 lot 3, ADR 0207 ; gains, ADR 0397 ; seulement l'argent, ADR 0453) : gains,
 * argent qui attend, relevés et primes ; `today` à Paris, lu avec le reste. La semaine (rythme,
 * objectif commun, classement) est dans « Ma semaine ».
 */
async function gains(space: CommercialSpace) {
  if (!space.commercial) return { kind: "missing" as const };
  if (!space.active) return { kind: "suspended" as const };
  const [results, bonusList, earned, statements, onboarding] = await Promise.all([
    space.supabase.rpc("commercial_results"),
    space.supabase.rpc("commercial_bonuses_list"),
    // Gains, relevés et factures (ADR 0397).
    getGains(space.supabase),
    space.supabase.rpc("commercial_statements_list"),
    // Argent qui attend : RIB et informations de facturation (lot 106, ADR 0453).
    space.demo ? Promise.resolve(demoOnboarding()) : getOnboarding(space.supabase),
  ]);
  const parsed = results.error ? null : resultsSchema.safeParse(results.data);
  const data = parsed?.success ? parsed.data : null;
  if (!data) return { kind: "unavailable" as const };
  return {
    kind: "ok" as const,
    data,
    bonuses: bonusList.data ?? [],
    bonusesError: Boolean(bonusList.error),
    gains: earned,
    statements: statements.data ?? [],
    money: onboarding
      ? commercialMoneyTodo({
          ribDone: onboarding.raw.ribDepositedOn !== null,
          billingDone: onboarding.raw.billingDone,
          statements: (statements.data ?? []).map((st) => ({
            id: st.id,
            period_end: st.period_end,
            total_cents: st.total_cents,
            invoice_mode: st.invoice_mode || null,
            paid_at: st.paid_at || null,
          })),
        })
      : null,
    today: parisToday(),
    zone: space.zone,
  };
}

/** « À venir » (F-197, lot 86, ADR 0397) : chaque prime possible et ce qu'il manque. */
async function aVenir(space: CommercialSpace) {
  if (!space.active) return { kind: "suspended" as const };
  return { kind: "ok" as const, gains: await getGains(space.supabase) };
}

/**
 * Relevé du mois et sa facture (F-197, lot 86, ADR 0397) : montants, numéro, état et date du
 * virement calculés ici ; lien signé de la facture déposée (10 min), hors démo.
 */
async function releve(space: CommercialSpace, id: string | undefined) {
  if (!space.active) return { kind: "suspended" as const };
  const statement = id ? await getStatement(space.supabase, id) : null;
  if (!statement) return { kind: "absent" as const };
  const invoice = statement.invoice;
  const billing = statement.billing;
  const totals =
    invoice?.mode === "preparee"
      ? {
          ht: invoice.total_ht_cents,
          vat: invoice.vat_cents ?? 0,
          ttc: invoice.total_ttc_cents ?? 0,
        }
      : billing
        ? commercialInvoiceTotals(statement.total_cents, billing.vat_mode)
        : null;
  const issuedOn = invoice ? parisDay(invoice.issued_at) : parisDay(new Date().toISOString());
  let depositedUrl: string | null = null;
  if (invoice?.mode === "deposee" && !space.demo) {
    const { data: row } = await space.supabase
      .from("commercial_invoices")
      .select("file_path")
      .eq("id", invoice.id)
      .maybeSingle();
    if (row?.file_path) {
      const { data: signed } = await space.supabase.storage
        .from("commercial-documents")
        .createSignedUrl(row.file_path, 600);
      depositedUrl = signed?.signedUrl ?? null;
    }
  }
  return {
    kind: "ok" as const,
    id: statement.id,
    month: statementMonth(statement),
    lineCount: statement.lines.length,
    periodEnd: statement.period_end,
    totalCents: statement.total_cents,
    invoice: invoice ? { mode: invoice.mode, paidAt: invoice.paid_at } : null,
    hasBilling: Boolean(billing),
    totals,
    vatMode: invoice?.vat_mode ?? billing?.vat_mode ?? null,
    payout: invoice?.paid_at ? parisDay(invoice.paid_at) : payoutDate(issuedOn),
    status: invoice?.paid_at ? ("paid" as const) : invoice ? invoice.mode : ("ready" as const),
    number:
      invoice?.number ??
      (billing ? invoiceNumber(billing.invoice_prefix, billing.next_number) : null),
    depositedUrl,
  };
}

/** Informations de facturation (F-197, lot 86, ADR 0397) : valeurs du formulaire et RIB. */
async function facturation(space: CommercialSpace) {
  if (!space.active || !space.commercial) return { kind: "suspended" as const };
  // La direction lit les lignes de tous les conseillers (F-516) : ici, seulement les siennes.
  const me = space.commercial.id;
  const [{ data: billing }, { data: onboarding }, { data: issued }] = await Promise.all([
    space.supabase.from("commercial_billing").select("*").eq("commercial_id", me).maybeSingle(),
    space.supabase
      .from("commercial_onboarding")
      .select("rib_depose_le")
      .eq("commercial_id", me)
      .maybeSingle(),
    space.supabase
      .from("commercial_invoices")
      .select("id")
      .eq("commercial_id", me)
      .eq("mode", "preparee")
      .limit(1)
      .maybeSingle(),
  ]);
  const name =
    [space.account.firstName, space.account.lastName].filter(Boolean).join(" ").trim() ||
    space.commercial?.nom ||
    "";
  const initial: BillingValues = billing
    ? {
        name: billing.legal_name,
        siret: billing.siret,
        address: billing.address,
        vatMode: billing.vat_mode === "assujetti" ? "assujetti" : "franchise",
        vatNumber: billing.vat_number ?? "",
        iban: billing.iban,
        prefix: billing.invoice_prefix,
        number: billing.next_number,
      }
    : {
        name,
        siret: "",
        address: "",
        vatMode: "franchise",
        vatNumber: "",
        iban: "",
        prefix: suggestedInvoicePrefix(name, new Date().getFullYear()),
        number: 1,
      };
  return {
    kind: "ok" as const,
    initial,
    locked: Boolean(issued),
    ribDeposeLe: onboarding?.rib_depose_le ?? null,
  };
}

/** Défi d'équipe (F-199, lot 88, ADR 0399) : le défi en cours et sa progression. */
async function defi(space: CommercialSpace) {
  if (!space.active) return { kind: "suspended" as const };
  const { data } = await space.supabase.rpc("commercial_current_challenge");
  const challenge = parseChallenge(data);
  const progress = challenge
    ? challengeProgress({
        done: challenge.done,
        target: challenge.target,
        endsOn: challenge.ends_on,
        today: parisToday(),
      })
    : null;
  return { kind: "ok" as const, challenge, progress };
}

const scoreSchema = z.object({
  met: n,
  signups: n,
  validated: n,
  subscribed: n,
  trials_done: n,
}) satisfies z.ZodType<Scorecard>;
const scorecardSchema = z.object({ now: scoreSchema, before: scoreSchema });
const monthSchema = z.object({ validated_month: n, objectif_valides_mois: n.nullable() });

/**
 * « Mes résultats » (F-514, ADR 0673) : la semaine et son objectif (ADR 0381), le taux de réussite,
 * l'équipe, les métiers qui manquent dans le secteur, et le bilan du lundi (ADR 0398).
 */
async function resultats(space: CommercialSpace) {
  if (!space.commercial) return { kind: "missing" as const };
  if (!space.active) return { kind: "suspended" as const };
  const [pace, score, results, coverage, week, challenge, book] = await Promise.all([
    getCommercialPace(space.supabase),
    space.supabase.rpc("commercial_scorecard"),
    space.supabase.rpc("commercial_results"),
    space.supabase.rpc("commercial_coverage"),
    space.supabase.rpc("commercial_week_review"),
    space.supabase.rpc("commercial_current_challenge"),
    readGuestbook(space),
  ]);
  const scores = scorecardSchema.safeParse(score.data);
  const month = monthSchema.safeParse(results.data);
  const reviewed = reviewSchema.safeParse(week.data);
  const review = reviewed.success ? reviewed.data : null;
  return {
    kind: "ok" as const,
    pace,
    score: scores.success ? scores.data : null,
    month: month.success
      ? { done: month.data.validated_month, target: month.data.objectif_valides_mois }
      : null,
    coverage: coverage.data ? zoneCoverage(coverage.data, space.zone, zoneTargets(space.zone)) : [],
    review: review
      ? { weekStart: review.week_start, stats: review.stats, feedback: review.feedback }
      : null,
    tips: review ? parseWeeklyTips(review.tips) : [],
    challenge: parseChallenge(challenge.data) !== null,
    words: book.words.filter((w) => w.kind === "mot").length,
    // Heure de la lecture : la rue des ateliers est à la lumière de Nice (ADR 0538).
    now: new Date().toISOString(),
  };
}

/** Vues du groupe « resultats » de l'espace commercial (ADR 0418). */
export const resultatsLoaders = {
  resultats,
  gains,
  "a-venir": aVenir,
  releve,
  facturation,
  defi,
} satisfies Record<string, CommercialLoader>;

/** Vues de ce groupe qui prennent un paramètre d'adresse. */
export const resultatsParams: Partial<Record<keyof typeof resultatsLoaders, CommercialParam>> = {
  releve: "id",
};
