import { Redirect } from "expo-router";

/** Ancienne place de la loupe (cachée de la barre depuis F-237) : renvoie à la saisie. */
export default function NewSearchTab() {
  return <Redirect href="/recherche" />;
}
