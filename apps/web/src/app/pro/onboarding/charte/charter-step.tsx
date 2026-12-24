import { SignedCharter } from "@/components/pro/charter/signed-charter";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { suiteHref } from "@/lib/artisan/guide";
import { stepHref } from "@/lib/artisan/settings-paths";
import { CharterDone } from "./charter-done";
import { CharterForm } from "./charter-form";

const t = fr.pro.onboarding.charter;

/**
 * Étape « Charte qualité » de l'inscription pro (ADR 0104) : lecture et signature, puis écran de
 * bienvenue avec le récapitulatif. « Relire la charte » affiche la version signée. Artisan validé
 * (`settings`) : page « Charte qualité » de « Mon entreprise » (F-332, ADR 0515).
 */
export async function CharterStep({ relire, settings }: { relire?: string; settings: boolean }) {
  const { supabase, userId, artisan, charter } = await getOnboardingContext();

  if (!charter) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name, last_name")
      .eq("user_id", userId)
      .single();
    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
    return (
      <div className="oc-wrap max-w-3xl">
        <CharterForm
          defaults={{
            name,
            company: artisan.nom_commercial ?? artisan.raison_sociale ?? "",
            siret: artisan.siret ?? "",
          }}
        />
      </div>
    );
  }

  if (relire)
    return (
      <div className="oc-wrap max-w-3xl">
        <SignedCharter backHref={stepHref("charte", settings)} />
      </div>
    );

  return (
    <div className="oc-wrap max-w-3xl">
      <CharterDone
        charter={charter}
        continueHref={settings ? "/pro/entreprise" : suiteHref("charte")}
        continueLabel={settings ? fr.pro.space.myCompany : t.next}
        rereadHref={stepHref("charte", settings, "?relire=1")}
      />
    </div>
  );
}
