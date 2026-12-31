import "server-only";
import { planComparison } from "@menao/core";
import { fr } from "@/i18n/fr";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.pro.landing;
const k = fr.pro.assistant.knowledge;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const price = (cents: number) => euros.format(cents / 100);
const avantagesOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * Texte de référence de l'assistant des pages Pro (ADR 0218) : les textes publiés de la page Pro
 * (mêmes sources que la page), les formules et le comparatif lus en base. L'assistant ne répond
 * qu'à partir de ce texte : il suit le site sans copie à tenir à jour.
 */
export async function proAssistantKnowledge(): Promise<string> {
  const supabase = createPublicClient();
  const [plans, features] = await Promise.all([
    mustRead(() =>
      supabase
        .from("plans")
        .select("code, nom, accroche, prix_mensuel_ht_centimes, avantages, ouverte")
        .order("ordre"),
    ),
    mustRead(() =>
      supabase.from("plan_features").select("categorie, libelle, detail, valeurs, ordre"),
    ),
  ]);
  const planList = plans ?? [];
  const entry = planList.find((plan) => plan.ouverte);
  const comparison = planComparison(
    features ?? [],
    planList.map((plan) => plan.code),
  );

  return [
    `# ${k.title}`,
    "",
    k.intro,
    "",
    `## ${k.presentation}`,
    t.teaser,
    t.hero.subtitle,
    ...t.hero.proofs.map((proof) => `- ${proof}`),
    "",
    `## ${k.steps}`,
    t.steps.subtitle,
    ...t.steps.items.map((step) => `- ${step.title} : ${step.text}`),
    "",
    `## ${k.features}`,
    `- ${t.features.voice.title} ${t.features.voice.text} ${t.features.voice.promise}`,
    `- ${t.features.request.title} ${t.features.request.text}`,
    ...t.features.items.map((item) => `- ${item.title} : ${item.text}`),
    "",
    `## ${k.commission}`,
    t.commission.text,
    ...t.commission.bullets.map((bullet) => `- ${bullet}`),
    t.commission.fees,
    "",
    `## ${k.fairness}`,
    t.fairness.subtitle,
    ...t.fairness.items.map((item) => `- ${item.title} : ${item.text}`),
    "",
    `## ${k.plans}`,
    t.plansSubtitle,
    // Un seul prix sur le site public (F-503, ADR 0662).
    ...(entry
      ? [
          `- ${k.entryPrice(entry.nom, price(entry.prix_mensuel_ht_centimes))}`,
          `- ${k.otherPrices}`,
        ]
      : []),
    ...planList.flatMap((plan) => [
      `### ${plan.nom}`,
      plan.accroche,
      ...(plan.ouverte ? [] : [k.planSoon]),
      ...avantagesOf(plan.avantages).map((avantage) => `- ${avantage}`),
    ]),
    `### ${t.engagement.title}`,
    ...t.engagement.steps.map((step, i) => `${i + 1}. ${step.title} : ${step.text}`),
    `- ${t.engagement.stop.title} : ${t.engagement.stop.text}`,
    `- ${t.engagement.year.title} : ${t.engagement.year.text}`,
    "- MENAO ne garantit aucun nombre de demandes ni de chantiers.",
    t.plansNote,
    ...(comparison.length
      ? [
          "",
          `## ${k.compare}`,
          ...comparison.flatMap((group) => [
            `### ${group.categorie}`,
            ...group.items.map(
              (item) =>
                `- ${item.libelle}${item.detail ? ` (${item.detail})` : ""} : ${item.cells
                  .map((cell, i) => {
                    const value =
                      cell.kind === "inclus"
                        ? k.included
                        : cell.kind === "absent"
                          ? k.notIncluded
                          : cell.text;
                    return `${planList[i]?.nom ?? ""} ${value}`;
                  })
                  .join(", ")}`,
            ),
          ]),
        ]
      : []),
    "",
    `## ${k.faq}`,
    ...t.faq.flatMap((item) => [`### ${item.q}`, item.a]),
    // FAQ complète des artisans (/pro/faq), par thème.
    ...fr.pro.faqPage.groups.flatMap((group) => [
      "",
      `## ${k.faq} : ${group.title}`,
      ...group.items.flatMap((item) => [`### ${item.q}`, item.a]),
    ]),
  ].join("\n");
}
