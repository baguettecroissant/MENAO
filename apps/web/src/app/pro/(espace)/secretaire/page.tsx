import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { SECRETARY_KEY } from "@/lib/artisan/menu-queries";
import { loadSecretaryView } from "@/lib/artisan/menu-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.secretaryPage.title} — MENAO` };

/**
 * Rubrique « Secrétaire » (ADR 0244) : d'abord les appels à traiter (rappeler, rendez-vous pris),
 * puis l'historique, l'essai et les réglages. Patron et chef d'équipe (ADR 0241). Hors formule :
 * présentation, et lien vers les formules pour le patron. L'écran est affiché par le navigateur
 * (ADR 0414) ; le serveur vérifie le droit et envoie la vue au cache.
 */
export default function SecretaryPage() {
  return <Seed queryKey={SECRETARY_KEY} seed={loadSecretaryView()} />;
}
