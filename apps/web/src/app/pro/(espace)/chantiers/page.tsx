import type { Metadata } from "next";
import { ChantiersApp } from "@/components/pro/app/chantiers-app";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE } from "@/lib/artisan/examples";
import { artisanActivity, requireProSpace } from "@/lib/artisan/space";

const t = fr.pro.chantiers;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Chantiers de l'artisan (F-18), refonte « Nette » (ADR 0248) : chiffres clés, filtres par phase,
 * liste. Tant que l'artisan n'a rien reçu : chantiers d'exemple (ADR 0184). Mode appli
 * (ADR 0408) : la page n'attend pas la liste, envoyée ensuite au cache du navigateur.
 */
export default async function ChantiersPage() {
  const { artisanId, teamPosition, examplesHiddenAt } = await requireProSpace();
  return (
    <ChantiersApp
      space={{ artisanId, teamPosition, examplesHiddenAt }}
      now={new Date()}
      seed={artisanActivity()}
      examplesBase={EXAMPLES_BASE}
    />
  );
}
