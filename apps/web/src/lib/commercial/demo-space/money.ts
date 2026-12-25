import "server-only";
import { addDays } from "@menao/core";
import type { Database } from "@menao/db";
import { DEMO_BONUS, demoId, demoPortfolio, type DemoBonus, type DemoStatement } from "./portfolio";
import type { Args } from "./prospects";

/**
 * Argent de la démo (F-373, ADR 0544) : résultats, gains, primes, relevés du 25 et factures, tous
 * calculés sur les primes du portefeuille.
 */

type Fn = Database["public"]["Functions"];

/** Mois de Paris (AAAA-MM) d'un instant. */
const monthOf = (iso: string) =>
  new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date(iso)).slice(0, 7);

/** Les six derniers mois, du plus ancien au mois en cours. */
function months(today: string): string[] {
  const list = [today.slice(0, 7)];
  while (list.length < 6) list.unshift(addDays(`${list[0]}-01`, -1).slice(0, 7));
  return list;
}
const total = (list: readonly DemoBonus[]) => list.reduce((sum, b) => sum + b.cents, 0);

export function demoResults() {
  const { artisans, bonuses, prospects, today } = demoPortfolio();
  const count = (dates: (string | null)[], month: string) =>
    dates.filter((d) => d !== null && monthOf(d) === month).length;
  const signed = artisans.map((a) => a.signedAt);
  const validated = artisans.map((a) => a.validatedAt);
  const paid = artisans.map((a) => a.firstPaidAt);
  const month = today.slice(0, 7);
  const mine = prospects.filter((p) => p.kind === "mine");
  const status = (value: string) => mine.filter((p) => p.status === value).length;
  return {
    signups: signed.length,
    validated: validated.filter(Boolean).length,
    subscribed: paid.filter(Boolean).length,
    signups_month: count(signed, month),
    validated_month: count(validated, month),
    subscribed_month: count(paid, month),
    by_month: months(today).map((m) => ({
      month: m,
      signups: count(signed, m),
      validated: count(validated, m),
      subscribed: count(paid, m),
    })),
    pipeline: {
      followed: mine.length,
      a_contacter: status("a_contacter"),
      rdv_pris: status("rdv_pris"),
      demo_faite: status("demo_faite"),
      pas_interesse: status("pas_interesse"),
    },
    bonuses: {
      pending: 0,
      validated_cents: total(bonuses.filter((b) => !b.paidAt)),
      paid_cents: total(bonuses.filter((b) => b.paidAt)),
    },
    prime_validation_centimes: DEMO_BONUS.validation,
    prime_abonnement_centimes: DEMO_BONUS.base,
    prime_abonnement_premium_centimes: DEMO_BONUS.premium,
    prime_abonnement_entreprise_centimes: DEMO_BONUS.entreprise,
    objectif_valides_mois: null,
  };
}

/** Primes, la plus récente d'abord (200 au plus, comme la base). */
export function demoBonuses(): Fn["commercial_bonuses_list"]["Returns"] {
  return [...demoPortfolio().bonuses]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 200)
    .map((b) => ({
      id: b.id,
      artisan: b.artisan,
      kind: b.kind,
      status: b.paidAt ? "payee" : "validee",
      amount_cents: b.cents,
      created_at: b.at,
      validate_after: b.at,
      validated_at: b.at,
      paid_at: b.paidAt as string,
    }));
}

export function demoGains() {
  const { artisans, bonuses, today } = demoPortfolio();
  const month = today.slice(0, 7);
  const current = bonuses.filter((b) => monthOf(b.at) === month);
  const byName = <T extends { artisan: string }>(list: T[]) =>
    list.sort((a, b) => a.artisan.localeCompare(b.artisan, "fr"));
  return {
    mois_centimes: total(current),
    validations_mois: current.filter((b) => b.kind === "validation").length,
    abonnements_mois: current.filter((b) => b.kind === "abonnement").length,
    payes_annee_centimes: total(
      bonuses.filter((b) => b.paidAt && monthOf(b.paidAt).startsWith(today.slice(0, 4))),
    ),
    mois: months(today).map((mois) => ({
      mois,
      centimes: total(bonuses.filter((b) => monthOf(b.at) === mois)),
    })),
    a_venir: [
      ...byName(
        artisans
          .filter((a) => a.status === "en_verification")
          .map((a) => ({
            artisan: a.nom,
            etape: "verification",
            date: null as string | null,
            plan: null as string | null,
            centimes: DEMO_BONUS.validation,
          })),
      ),
      // Les fins d'essai les plus proches d'abord : ce sont les prochaines primes.
      ...artisans
        .filter((a) => a.sub === "trialing")
        .sort((a, b) => (a.trialEnd as string).localeCompare(b.trialEnd as string))
        .map((a) => ({
          artisan: a.nom,
          etape: "essai",
          date: a.trialEnd,
          plan: a.plan,
          centimes: DEMO_BONUS[a.plan ?? "base"],
        })),
      ...byName(
        artisans
          .filter((a) => a.status === "brouillon")
          .map((a) => ({
            artisan: a.nom,
            etape: "dossier",
            date: null,
            plan: null,
            centimes: DEMO_BONUS.validation,
          })),
      ),
    ],
  };
}

export function demoStatements(): Fn["commercial_statements_list"]["Returns"] {
  return [...demoPortfolio().statements].reverse().map((s) => ({
    id: s.id,
    period_start: s.start,
    period_end: s.end,
    issued_at: s.issuedAt,
    total_cents: s.cents,
    invoice_mode: (s.invoicedAt ? "preparee" : null) as string,
    invoice_number: (s.invoicedAt ? s.number : null) as string,
    invoice_issued_at: s.invoicedAt as string,
    total_ttc_cents: (s.invoicedAt ? s.cents : null) as number,
    paid_at: s.paidAt as string,
  }));
}

export const DEMO_RSAC = "2026 AC 00042";
/** RIB déposé et facturation renseignée avec le contrat, une semaine avant la première visite. */
export const demoRibDate = () => addDays(demoPortfolio().start, -7);
/** IBAN d'exemple de la documentation bancaire, jamais attribué. */
const IBAN = "FR1420041010050500013M02606";

/** Identité de facturation de Sarah ; les numéros repartent à 1 chaque année. */
export function demoBilling() {
  const { statements, today } = demoPortfolio();
  const year = today.slice(0, 4);
  const sent = statements.filter((s) => s.invoicedAt && s.number.startsWith(`SK-${year}-`));
  return {
    commercial_id: demoId(400),
    legal_name: "Sarah K.",
    siret: "00000183700018",
    address: "12 rue de l'Exemple, 06000 Nice",
    vat_mode: "franchise",
    vat_number: null,
    iban: IBAN,
    iban_end: IBAN.slice(-4),
    invoice_prefix: `SK-${year}-`,
    next_number: sent.length + 1,
    updated_at: `${demoRibDate()}T08:00:00Z`,
  };
}

function invoice(s: DemoStatement) {
  if (!s.invoicedAt) return null;
  const billing = demoBilling();
  return {
    id: demoId(3_500 + Number(s.id.slice(-3))),
    mode: "preparee",
    number: s.number,
    issued_at: s.invoicedAt,
    total_ht_cents: s.cents,
    vat_cents: 0,
    total_ttc_cents: s.cents,
    vat_mode: "franchise",
    seller: { ...billing, rsac: DEMO_RSAC },
    has_file: false,
    paid_at: s.paidAt,
    payout_reference: s.paidAt ? `VIR ${s.number}` : null,
  };
}

export function demoStatement(args: Args = {}) {
  const s = demoPortfolio().statements.find((x) => x.id === args.p_id);
  if (!s) return null;
  return {
    id: s.id,
    commercial_id: demoId(400),
    agent: "Sarah K.",
    rsac: DEMO_RSAC,
    rsac_greffe: "Nice",
    period_start: s.start,
    period_end: s.end,
    issued_at: s.issuedAt,
    total_cents: s.cents,
    lines: s.lines.map((b) => ({
      artisan: b.artisan,
      kind: b.kind,
      plan: b.plan,
      validated_at: b.at,
      amount_cents: b.cents,
    })),
    invoice: invoice(s),
    billing: demoBilling(),
  };
}
