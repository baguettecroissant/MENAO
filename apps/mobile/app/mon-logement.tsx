import { useLocalSearchParams } from "expo-router";
import { Building2 } from "lucide-react-native";
import { GuestInvite } from "@/components/guest-invite";
import { LogementScreen } from "@/components/logement-screen";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import { useSession } from "@/lib/session";

/**
 * « Mon logement » (F-237) et « Mes logements » (F-477), ouverts depuis l'accueil et l'onglet
 * « Compte » ; `?bien=` : la fiche d'un bien.
 */
export default function MonLogement() {
  const { signedIn } = useSession();
  const { bien } = useLocalSearchParams<{ bien?: string }>();
  if (!signedIn) {
    return (
      <GuestInvite
        icon={Building2}
        title={fr.clientSpace.logement.title}
        text={fr.clientSpace.logement.lead}
        header={<TopBar />}
      />
    );
  }
  return <LogementScreen homeId={bien ?? null} />;
}
