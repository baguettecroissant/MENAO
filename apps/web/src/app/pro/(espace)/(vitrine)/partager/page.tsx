import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { SHARE_KEY } from "@/lib/artisan/menu-queries";
import { loadShareView } from "@/lib/artisan/share-view";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.space.storefront} — MENAO` };

/**
 * Ma vitrine › « Partager » (lot 104, F-249, ADR 0447) : carte de visite, cartes à imprimer,
 * fiche sur internet et parrainage. L'écran est affiché par le navigateur (ADR 0414).
 */
export default function SharePage() {
  return <Seed queryKey={SHARE_KEY} seed={loadShareView()} />;
}
