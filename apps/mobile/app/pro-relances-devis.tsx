import { Redirect } from "expo-router";

/**
 * Ancien écran « Relances des devis sans réponse » (F-306) : les relances sont désormais dans le
 * bloc « Mes conditions » de « Mes réglages de devis » (lot 116). Gardé pour les liens existants.
 */
export default function QuoteRemindersRedirect() {
  return <Redirect href="/pro-reglages-devis/conditions" />;
}
