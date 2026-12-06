import { Users } from "lucide-react-native";
import { GuestInvite } from "@/components/guest-invite";
import { MyArtisansScreen } from "@/components/my-artisans";
import { fr } from "@/i18n/fr";
import { useSession } from "@/lib/session";

/**
 * « Mes artisans » (F-237), ouvert depuis « Mon compte » (photo de l'en-tête de l'accueil, F-239) :
 * artisans du compte, sinon invitation à se connecter.
 */
export default function Artisans() {
  const { signedIn } = useSession();
  if (!signedIn) return <GuestInvite icon={Users} {...fr.guest.artisans} />;
  return <MyArtisansScreen />;
}
