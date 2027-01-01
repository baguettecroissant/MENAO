import {
  parseLaunchOffer,
  planCardPoints,
  planComparison,
  planGains,
  planMonthlyRequests,
  strikePriceCents,
  type PlanGains,
} from "@menao/core";
import { secondYearPriceCents } from "@menao/documents";
import type { RatePlan } from "@/components/pro/signup/plan-reveal";
import type { PricingPlan } from "@/components/pro-landing/pricing-plans";
import { fr } from "@/i18n/fr";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";
import { planAgentsLine } from "./plan-agents";

const avantagesOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

const readPlans = () =>
  mustRead(() =>
    createPublicClient()
      .from("plans")
      .select(
        "code, nom, accroche, prix_mensuel_ht_centimes, prix_reference_ht_centimes, avantages, points, ouverte, recommandee, limites",
      )
      .order("ordre"),
  );
const readFeatures = () =>
  mustRead(() =>
    createPublicClient().from("plan_features").select("categorie, libelle, detail, valeurs, ordre"),
  );
type PlanRow = NonNullable<Awaited<ReturnType<typeof readPlans>>>[number];

/** Une formule sans aucun montant : ce que le site public en montre (F-503, ADR 0662). */
const publicPlan = (plan: PlanRow): PricingPlan => ({
  code: plan.code,
  nom: plan.nom,
  accroche: plan.accroche,
  avantages: avantagesOf(plan.avantages),
  points: planCardPoints(plan.points),
  scope: planScope(plan.limites),
  ouverte: plan.ouverte,
  recommandee: plan.recommandee,
  agents: planAgentsLine(plan.limites),
  requests: planMonthlyRequests(plan.limites),
});

/**
 * Formules et comparatif lus en base (tables plans et plan_features, F-15, ADR 0200), partagés par
 * les pages publiques (ADR 0265). Un seul montant en sort : le prix d'entrée (F-503, ADR 0662).
 */
export async function loadPricing() {
  const [plans, features] = await Promise.all([readPlans(), readFeatures()]);
  const pricingPlans = (plans ?? []).map(publicPlan);
  const first = plans?.find((plan) => plan.ouverte) ?? null;
  const comparison = planComparison(
    features ?? [],
    pricingPlans.map((plan) => plan.code),
  );
  const recommended = plans?.find((p) => p.recommandee) ?? null;
  const facts: PlanFacts = {
    minutes: limitNumber(recommended?.limites, ["agents", "voix_minutes"]),
    requests: limitNumber(recommended?.limites, ["demandes_mois"]),
    baseRequests: limitNumber(plans?.[0]?.limites, ["demandes_mois"]),
    accounts: limitNumber(recommended?.limites, ["comptes"]),
  };
  return {
    pricingPlans,
    comparison,
    facts,
    /** « À partir de » : la première formule ouverte. */
    entry: first ? { nom: first.nom, monthlyCents: first.prix_mensuel_ht_centimes } : null,
  };
}

/**
 * Les trois tarifs, pour un artisan qui a créé son compte (F-503, ADR 0662) : première année, prix
 * barré pendant l'offre de lancement (ADR 0431) et deuxième année (ADR 0520).
 */
export async function loadRates(): Promise<RatePlan[]> {
  const [plans, launchOffer, features] = await Promise.all([
    readPlans(),
    mustRead(() => createPublicClient().rpc("launch_offer")),
    readFeatures(),
  ]);
  const offer = parseLaunchOffer(launchOffer);
  const open = (plans ?? []).filter((plan) => plan.ouverte);
  const comparison = planComparison(
    features ?? [],
    open.map((plan) => plan.code),
  );
  return open.map((plan, index) => {
    const monthlyCents = plan.prix_mensuel_ht_centimes;
    const reference = plan.prix_reference_ht_centimes;
    return {
      ...publicPlan(plan),
      monthlyCents,
      strikeCents: strikePriceCents(monthlyCents, reference, offer),
      secondYearCents: secondYearPriceCents(monthlyCents, reference),
      contents: planGains(comparison, index),
    };
  });
}

/**
 * Tout ce que comprend chaque formule (F-507), pour « Votre abonnement ». Sans réponse de la base,
 * l'écran s'affiche sans ce détail : il ne doit pas empêcher de s'abonner.
 */
export async function loadPlanGains(codes: string[]): Promise<Record<string, PlanGains>> {
  const features = await readFeatures().catch(() => null);
  if (!features?.length) return {};
  const comparison = planComparison(features, codes);
  return Object.fromEntries(codes.map((code, index) => [code, planGains(comparison, index)]));
}

/** Métiers (null : illimités) et comptes d'une formule, lus dans `limites`. */
function planScope(limites: unknown): { trades: number | null; accounts: number } | null {
  const accounts = limitNumber(limites, ["comptes"]);
  return accounts === null ? null : { trades: limitNumber(limites, ["metiers"]), accounts };
}

/** Chiffres de la formule recommandée repris dans le comparatif (ADR 0368), lus dans `limites`. */
export type PlanFacts = {
  minutes: number | null;
  requests: number | null;
  baseRequests: number | null;
  accounts: number | null;
};

function limitNumber(limites: unknown, path: readonly string[]): number | null {
  let value: unknown = limites;
  for (const key of path) {
    value = value && typeof value === "object" ? (value as Record<string, unknown>)[key] : null;
  }
  return typeof value === "number" && value > 0 ? value : null;
}

/** Questions sur les objections (ADR 0265), reprises de la FAQ des artisans. */
type FaqItem = { q: string; a: string };

export function proObjections(): FaqItem[] {
  const groups: readonly { items: readonly FaqItem[] }[] = fr.pro.faqPage.groups;
  const all: FaqItem[] = [...fr.pro.landing.faq, ...groups.flatMap((group) => group.items)];
  const objections: readonly string[] = fr.pro.landing.objections;
  return objections
    .map((question) => all.find((item) => item.q === question))
    .filter((item): item is FaqItem => item !== undefined);
}
