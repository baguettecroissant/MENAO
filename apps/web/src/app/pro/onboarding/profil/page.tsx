import { redirectToSettings } from "@/lib/artisan/settings-redirect";
import { ProfileStep } from "./profile-step";

export default async function ProfileStepPage() {
  // Artisan validé : « Ma fiche » dans « Ma vitrine » (F-332, ADR 0515).
  await redirectToSettings("profil");
  return <ProfileStep settings={false} />;
}
