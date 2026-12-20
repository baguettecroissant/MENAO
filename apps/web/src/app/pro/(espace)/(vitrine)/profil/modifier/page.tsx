import type { Metadata } from "next";
import { ProfileStep } from "@/app/pro/onboarding/profil/profile-step";
import { AnchorRedirect } from "@/components/anchor-redirect";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";

const title = fr.pro.space.publicProfile;

export const metadata: Metadata = { title: `${title} — MENAO` };

/**
 * Modifier « Ma fiche » (F-332, ADR 0515), dans « Ma vitrine » : image, présentation et
 * réalisations, comme à l'inscription. Le logo des documents a sa page dans « Mon entreprise ».
 */
export default function EditPublicProfilePage() {
  return (
    <SettingsFrame back="storefront" title={title}>
      {/* Ancien lien « …/profil#logo » : le logo a sa page dans « Mon entreprise ». */}
      <AnchorRedirect anchor="logo" to={settingsHref("logo")} />
      <ProfileStep settings />
    </SettingsFrame>
  );
}
