import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { STOREFRONT_PROFILE_KEY } from "@/lib/artisan/menu-queries";
import { loadStorefrontProfileView } from "@/lib/artisan/menu-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.publicProfile.title} — MENAO` };

/**
 * « Ma fiche publique » (F-10) : la fiche telle que la voient les particuliers, même tant que
 * l'artisan n'est pas visible, avec les conseils pour la rendre plus convaincante. L'écran est
 * affiché par le navigateur (ADR 0414) ; le serveur envoie la vue au cache.
 */
export default function MyPublicProfilePage() {
  return <Seed queryKey={STOREFRONT_PROFILE_KEY} seed={loadStorefrontProfileView()} />;
}
