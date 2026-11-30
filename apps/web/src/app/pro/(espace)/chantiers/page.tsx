import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { proActivityKey } from "@/lib/artisan/agenda-queries";
import { artisanActivity, requireProSpace } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const t = fr.pro.chantiers;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Chantiers de l'artisan (F-18), refonte « Nette » (ADR 0248) : chiffres clés, filtres par phase,
 * liste. Tant que l'artisan n'a rien reçu : chantiers d'exemple (ADR 0184). L'écran est affiché
 * par le navigateur (ADR 0408, 0414) ; le serveur envoie la liste au cache.
 */
export default async function ChantiersPage() {
  const { artisanId } = await requireProSpace();
  return <Seed queryKey={proActivityKey(artisanId)} seed={artisanActivity()} />;
}
