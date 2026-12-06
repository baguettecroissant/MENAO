import { AccountScreen } from "@/components/account-screen";
import { GuestAccount } from "@/components/guest-account";
import { useSession } from "@/lib/session";

/**
 * Onglet « Compte » du particulier (F-237) : « Mon compte » sans bouton de retour, sinon
 * l'invitation à se connecter. L'écran `/compte` reste ouvert aux liens et à l'espace artisan.
 */
export default function MonCompte() {
  const { signedIn } = useSession();
  if (!signedIn) return <GuestAccount back={false} />;
  return <AccountScreen back={false} />;
}
