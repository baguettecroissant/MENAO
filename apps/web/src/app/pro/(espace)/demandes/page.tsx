import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { fetchRequestsData, requestsKey } from "@/lib/artisan/requests-data";
import { artisanActivity, requireTeamPermission } from "@/lib/artisan/space";
import { Seed } from "@/lib/query/seed";

const t = fr.pro.onboarding.requests;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Demandes reçues (F-16, F-17), refonte « Nette » (ADR 0248) : chiffres clés, demandes à traiter
 * puis déjà traitées. Tant que l'artisan n'a rien reçu : demandes d'exemple (ADR 0184). L'écran
 * est affiché par le navigateur (ADR 0406, 0414) ; le serveur envoie ses données au cache.
 */
export default async function ArtisanRequestsPage() {
  const space = await requireTeamPermission("requests");
  const info = {
    artisanId: space.artisanId,
    teamPosition: space.teamPosition,
    examplesHiddenAt: space.examplesHiddenAt,
  };
  return (
    <Seed
      queryKey={requestsKey(space.artisanId)}
      seed={artisanActivity().then((activity) =>
        fetchRequestsData(space.supabase, info, activity, new Date()),
      )}
    />
  );
}
