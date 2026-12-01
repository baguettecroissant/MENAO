import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { ACCOUNTANT_KEY } from "@/lib/artisan/space-queries";
import { loadAccountantView } from "@/lib/artisan/space-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.accountant.title} — MENAO` };

/**
 * Envoi au comptable (F-63) : réglages, « Envoyer maintenant » et derniers envois. Affiché par le
 * navigateur (`AccountantScreen`, ADR 0416) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AccountantPage() {
  await requireTeamPermission("accounting");
  return <Seed queryKey={ACCOUNTANT_KEY} seed={loadAccountantView()} />;
}
