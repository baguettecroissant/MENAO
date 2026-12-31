import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.proLive.balance.title} — MENAO` };

/**
 * « Mon solde » (F-498, ADR 0658). L'écran est affiché par le navigateur (ADR 0413), qui lit le
 * solde chez Stripe ; le serveur vérifie seulement le droit, sans attendre Stripe.
 */
export default async function BalanceRoute() {
  await requireTeamPermission("money");
  return null;
}
