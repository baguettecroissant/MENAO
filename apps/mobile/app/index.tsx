import { WELCOME_SEEN_KEY } from "@menao/core";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { kv } from "@/lib/kv";
import { useSession } from "@/lib/session";

/**
 * Aiguillage au lancement : l'accueil pour tous, sans compte ; l'espace pro ou l'équipe sinon.
 * Première ouverture sans compte (lot 100, F-244) : les pages de bienvenue d'abord, une seule fois.
 */
export default function Index() {
  const { space, signedIn } = useSession();
  const [welcomeSeen, setWelcomeSeen] = useState<boolean | null>(signedIn ? true : null);

  useEffect(() => {
    // Un compte déjà connecté connaît MENAO : pas de bienvenue après une déconnexion.
    if (signedIn) {
      kv.set(WELCOME_SEEN_KEY, "1");
      return;
    }
    let active = true;
    kv.get(WELCOME_SEEN_KEY).then((value) => {
      if (active) setWelcomeSeen(value !== null);
    });
    return () => {
      active = false;
    };
  }, [signedIn]);

  switch (space) {
    case "artisan":
      return <Redirect href="/pro" />;
    case "equipe":
      return <Redirect href="/equipe" />;
    default:
      if (welcomeSeen === null) return null;
      return <Redirect href={welcomeSeen ? "/accueil" : "/bienvenue"} />;
  }
}
