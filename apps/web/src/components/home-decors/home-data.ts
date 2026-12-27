import "server-only";
import { fr } from "@/i18n/fr";
import { seoCatalog } from "@/lib/site/catalog";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";
import type { HomeData } from "./home-landing";

const faq = fr.pages.faq;

/** Contenu de l'accueil (ADR 0264) : métiers et communes du catalogue, formule d'entrée, questions. */
export async function homeData(): Promise<HomeData> {
  const [{ trades, communes }, plans] = await Promise.all([
    seoCatalog(),
    mustRead(() =>
      createPublicClient()
        .from("plans")
        .select("nom, prix_mensuel_ht_centimes, ouverte")
        .order("ordre"),
    ),
  ]);
  const entry = plans?.find((plan) => plan.ouverte);
  return {
    trades,
    communes,
    price: entry ? { cents: entry.prix_mensuel_ht_centimes, plan: entry.nom } : null,
    // Gratuité, nombre d'artisans, coordonnées, contrôle, paiement, commission.
    faq: [...faq.project.items.slice(0, 3), faq.trust.items[0]!, ...faq.payments.items.slice(0, 2)],
  };
}
