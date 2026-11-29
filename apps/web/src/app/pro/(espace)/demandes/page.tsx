import type { Metadata } from "next";
import { RequestsApp } from "@/components/pro/app/requests-app";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE } from "@/lib/artisan/examples";
import { fetchRequestsData } from "@/lib/artisan/requests-data";
import { artisanActivity, requireTeamPermission } from "@/lib/artisan/space";

const t = fr.pro.onboarding.requests;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Demandes reçues (F-16, F-17), refonte « Nette » (ADR 0248) : chiffres clés, demandes à traiter
 * puis déjà traitées. Tant que l'artisan n'a rien reçu : demandes d'exemple (ADR 0184).
 * Mode appli (ADR 0406) : la page n'attend pas ses données, envoyées ensuite au cache du navigateur.
 */
export default async function ArtisanRequestsPage() {
  const space = await requireTeamPermission("requests");
  const now = new Date();
  const info = {
    artisanId: space.artisanId,
    teamPosition: space.teamPosition,
    examplesHiddenAt: space.examplesHiddenAt,
  };
  return (
    <RequestsApp
      space={info}
      now={now}
      examplesBase={EXAMPLES_BASE}
      seed={artisanActivity().then((activity) =>
        fetchRequestsData(space.supabase, info, activity, now),
      )}
    />
  );
}
