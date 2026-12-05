import { PRO_KEY } from "./agenda-queries";
import { refreshQuoteSettingsView } from "./quote-settings-actions";

export const QUOTE_SETTINGS_KEY = [...PRO_KEY, "reglages-devis"] as const;

/** Lecture de « Mes réglages de devis » (F-235), partagée par l'écran et le préchargement. */
export const quoteSettingsQuery = {
  queryKey: QUOTE_SETTINGS_KEY,
  queryFn: () => refreshQuoteSettingsView(),
};
