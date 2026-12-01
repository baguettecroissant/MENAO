import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireProSpace } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.helpCenter.title} — MENAO` };

/**
 * « Aide et support » de l'espace artisan (F-86, ADR 0236). Affichée par le navigateur
 * (`HelpScreen`, ADR 0416) : rien à lire, la page vérifie seulement l'accès.
 */
export default async function ArtisanHelpPage() {
  await requireProSpace();
  return null;
}
