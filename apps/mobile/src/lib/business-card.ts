/**
 * Carte de visite de l'artisan (F-379, ADR 0549) : textes affichés sur la carte, à partir des
 * données de « Mon profil ». Fonctions pures, testées ; aucune lecture réseau.
 */

/**
 * Téléphone lisible : un numéro français enregistré au format E.164 (« +33612345678 ») s'écrit
 * « 06 12 34 56 78 » ; un autre numéro reste tel quel. Rien si vide.
 */
export function cardPhone(phone: string | null | undefined): string | null {
  const value = phone?.trim() ?? "";
  if (!value) return null;
  const french = /^\+33(\d{9})$/.exec(value.replace(/\s/g, ""));
  if (!french) return value;
  return `0${french[1]}`.replace(/(\d{2})(?=\d)/g, "$1 ");
}

const fold = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

export type BusinessCardInfo = {
  /** Nom en grand : l'entreprise, sinon la personne. */
  name: string;
  /** Prénom et nom, s'ils diffèrent du nom en grand. */
  person: string | null;
  trade: string | null;
  phone: string | null;
};

/** Lignes de la carte : une donnée absente n'a pas de ligne. */
export function businessCardInfo(input: {
  name: string;
  company: string | null;
  trade: string | null;
  phone?: string | null;
}): BusinessCardInfo {
  const person = input.name.trim();
  const name = input.company?.trim() || person;
  return {
    name,
    person: person && fold(person) !== fold(name) ? person : null,
    trade: input.trade?.trim() || null,
    phone: cardPhone(input.phone),
  };
}
