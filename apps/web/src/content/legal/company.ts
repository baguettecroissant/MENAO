/**
 * Société éditrice (F-180) : les pages légales la reprennent toutes de ce fichier.
 */
// TODO(legal) : ajouter le numéro de TVA et le téléphone (loi du 21 juin 2004, article 6).
export const COMPANY = {
  name: "MENAO FRANCE",
  form: "société par actions simplifiée au capital de 1 000 euros",
  address: "C/o Flex-O Nice Aéroport, Air Promenade, 470 promenade des Anglais, 06200 Nice",
  registry:
    "immatriculée au registre du commerce et des sociétés de Nice sous le numéro 134 197 516",
  siret: "134 197 516 00013",
  email: "contact@menao.fr",
  director: "Mickaël Lamare",
} as const;

/** « MENAO FRANCE, société par actions simplifiée au capital de 1 000 euros, 470 promenade… » */
export const COMPANY_LINE = `${COMPANY.name}, ${COMPANY.form}, dont le siège est ${COMPANY.address}, ${COMPANY.registry}`;

/** Date de la version en cours des textes légaux. */
export const LEGAL_UPDATED_AT = "2026-11-23";
