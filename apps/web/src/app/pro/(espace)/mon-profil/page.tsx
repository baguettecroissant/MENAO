import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { PROFILE_HUB_KEY } from "@/lib/artisan/profile-hub-queries";
import { loadProfileHubView } from "@/lib/artisan/profile-hub-view";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.hub.title} — MENAO` };

/**
 * « Mon profil » de l'artisan sur le site (ADR 0131), comme dans l'application (ADR 0129) :
 * mêmes règles (`profileStrength`, `profileHubStatuses`), mêmes rubriques, plus l'abonnement.
 * L'écran est affiché par le navigateur (ADR 0413) ; le serveur envoie ses données au cache.
 */
export default function MyProfilePage() {
  return <Seed queryKey={PROFILE_HUB_KEY} seed={loadProfileHubView()} />;
}
