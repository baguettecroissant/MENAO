import { PRO_KEY } from "./agenda-queries";
import { refreshLibraryPageView } from "./library-page-view-actions";

export const LIBRARY_KEY = [...PRO_KEY, "bibliotheque"] as const;

/** Lecture de la Bibliothèque (ADR 0412), partagée par l'écran et le préchargement. */
export const libraryQuery = { queryKey: LIBRARY_KEY, queryFn: () => refreshLibraryPageView() };

/** Paramètres posés par les actions qui changent la bibliothèque (import, hausse, suppression…). */
export const LIBRARY_AFTER_ACTION = [
  "menao",
  "importe",
  "annule",
  "factures",
  "hausse",
  "supprime",
  "depart",
];

/** Ceux qui parlent des ouvrages de l'entreprise : l'écran s'ouvre sur « Mes ouvrages » (F-378). */
export const LIBRARY_OWN_ACTIONS = ["importe", "annule", "factures", "hausse", "supprime"];
