import type { Metadata } from "next";
import { LogoCard } from "@/app/pro/onboarding/profil/logo-card";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { documentLogoUrl } from "@/lib/documents/logo";

const title = fr.pro.hub.rows.logo;

export const metadata: Metadata = { title: `${title} — MENAO` };

/**
 * « Logo de l'entreprise » (F-332, ADR 0515) : le seul endroit où se règle le logo des devis,
 * factures et PV, le même que celui de l'inscription.
 */
export default async function CompanyLogoPage() {
  const { supabase, userId, artisan } = await getOnboardingContext();
  const logoUrl = await documentLogoUrl(supabase, artisan.logo_path);
  return (
    <SettingsFrame back="company" title={title}>
      <div className="max-w-3xl">
        <LogoCard userId={userId} logoUrl={logoUrl} hasLogo={artisan.logo_path !== null} />
      </div>
    </SettingsFrame>
  );
}
