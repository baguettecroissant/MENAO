import { Redirect } from "expo-router";
import { LogementAddScreen } from "@/components/logement-add";
import { useSession } from "@/lib/session";

/** « Ajouter un autre logement » (F-477). */
export default function MonLogementAjouter() {
  const { signedIn } = useSession();
  return signedIn ? <LogementAddScreen /> : <Redirect href="/mon-logement" />;
}
