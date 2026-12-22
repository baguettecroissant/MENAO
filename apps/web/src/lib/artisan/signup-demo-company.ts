/**
 * L'entreprise fictive de l'inscription de démonstration (ADR 0522), la même que dans la maquette :
 * SIRET jamais attribué (« 000 »), numéro de téléphone réservé à la fiction, IBAN d'exemple public.
 */
export const DEMO_COMPANY = {
  name: "Lenoir Plomberie",
  firstName: "Marc",
  lastName: "Lenoir",
  siren: "000127001",
  siret: "00012700100014",
  street: "1 rue Fictive",
  postalCode: "06000",
  city: "Nice",
  citycode: "06088",
  phone: "+33639981234",
  iban: "FR14 2004 1010 0505 0001 3M02 606",
  ibanShort: "FR14 •••• 2606",
  activity: "plomberie",
} as const;

export const DEMO_PERSON = `${DEMO_COMPANY.firstName} ${DEMO_COMPANY.lastName}`;
export const DEMO_ADDRESS = `${DEMO_COMPANY.street}, ${DEMO_COMPANY.postalCode} ${DEMO_COMPANY.city}`;
