/**
 * Versions des textes acceptés à l'inscription d'un particulier (table `legal_acceptances`).
 * TODO(legal) : les conditions d'utilisation des particuliers attendent l'adhésion de MENAO à un
 * médiateur de la consommation (ADR 0550).
 */
export const LEGAL_DOCUMENT_VERSIONS = {
  cgu: "2026-10-09-brouillon",
  confidentialite: "2026-12-26",
} as const;

/**
 * Textes acceptés par un professionnel (ADR 0550) : ses propres conditions d'utilisation et sa
 * politique de confidentialité. La base demande toujours une valeur pour `cgv_artisan` : les
 * conditions de vente n'existent plus, remplacées par le contrat signé, et la version désigne les
 * conditions d'utilisation des professionnels.
 */
export const ARTISAN_LEGAL_VERSIONS = {
  cgu: "2026-12-26-professionnels",
  confidentialite: "2026-12-26-professionnels",
  cgv_artisan: "2026-12-26-cgu-professionnels",
} as const;

export type LegalDocument = keyof typeof ARTISAN_LEGAL_VERSIONS;

export const SIGNUP_REQUIRED_DOCUMENTS = [
  "cgu",
  "confidentialite",
] as const satisfies readonly LegalDocument[];

export const ARTISAN_SIGNUP_REQUIRED_DOCUMENTS = [
  ...SIGNUP_REQUIRED_DOCUMENTS,
  "cgv_artisan",
] as const satisfies readonly LegalDocument[];
