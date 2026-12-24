import { guideBlocks } from "@menao/core";
import type { Metadata } from "next";
import { WelcomeView } from "@/components/pro/signup/welcome-view";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { guideFromContext } from "@/lib/artisan/guide";
import { ClearSignupDraft } from "./clear-signup-draft";

const t = fr.pro.signUp.welcome;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * « Votre profil est créé » (ADR 0110) : aperçu de la fiche avec les choix du parcours, puis la
 * suite de l'inscription (charte et documents). Le résultat de la vérification du SIRET auprès de
 * l'INSEE, faite à la création du compte, y est signalé s'il pose problème.
 */
export default async function ArtisanWelcomePage() {
  const context = await getOnboardingContext();
  const { supabase, artisan, tradeCodes } = context;
  // Les trois blocs du parcours guidé (ADR 0373), avec leur durée.
  const guide = guideFromContext(context);
  const blocks = guideBlocks(guide.steps);
  const kbisVerified = context.documents.some(
    (doc) => doc.type === "kbis" && doc.source === "registre" && doc.status === "valide",
  );
  const { data: trades } = await supabase
    .from("trades")
    .select("code, label")
    .in("code", tradeCodes.length ? tradeCodes : ["-"])
    .order("sort_order");

  const name = artisan.nom_commercial ?? artisan.raison_sociale ?? fr.pro.signUp.company.manualName;
  const sirene: keyof typeof t.sirene | null =
    artisan.siret === null
      ? "siret_missing"
      : artisan.sirene_checked_at === null
        ? "unavailable"
        : artisan.sirene_active === false
          ? "inactive"
          : null;

  return (
    <>
      <ClearSignupDraft />
      <WelcomeView
        name={name}
        trades={(trades ?? []).map((trade) => trade.label)}
        zone={
          artisan.base_label && artisan.radius_km
            ? { place: artisan.base_label, km: artisan.radius_km }
            : null
        }
        sirene={sirene}
        blocks={blocks}
        kbisVerified={kbisVerified}
      />
    </>
  );
}
