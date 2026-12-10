/**
 * Flotte cible des Alpes-Maritimes (ADR 0425) : artisans visés par métier et par secteur, soit
 * 602 artisans sur 70 cases. Hypothèse de départ, calculée le 02/12/2026 : la part d'un métier
 * suit la demande estimée (75 %) et son poids parmi les entreprises actives du département (25 %) ;
 * elle est répartie entre les secteurs selon leur population et leurs entreprises, avec au moins
 * 3 artisans par case. À recalculer dès que les demandes réelles sont connues.
 * Liste des métiers (F-272, ADR 0468) : les cases du chauffagiste et du charpentier sont ajoutées à
 * celles du plombier et du couvreur ; l'étancheur part du minimum de 3 artisans par case.
 */
export const FLEET_TARGET: Readonly<Record<string, Readonly<Record<number, number>>>> = {
  plombier: { 1: 53, 2: 10, 3: 23, 4: 19, 5: 19 },
  electricien: { 1: 34, 2: 5, 3: 14, 4: 12, 5: 12 },
  climaticien: { 1: 13, 2: 3, 3: 6, 4: 5, 5: 5 },
  macon: { 1: 44, 2: 7, 3: 16, 4: 14, 5: 12 },
  peintre: { 1: 28, 2: 4, 3: 11, 4: 9, 5: 7 },
  plaquiste: { 1: 8, 2: 3, 3: 3, 4: 3, 5: 3 },
  carreleur: { 1: 13, 2: 3, 3: 5, 4: 4, 5: 4 },
  menuisier: { 1: 15, 2: 3, 3: 6, 4: 5, 5: 5 },
  serrurier: { 1: 8, 2: 3, 3: 3, 4: 3, 5: 3 },
  couvreur: { 1: 11, 2: 6, 3: 8, 4: 6, 5: 6 },
  etancheur: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
  facadier: { 1: 7, 2: 3, 3: 3, 4: 3, 5: 3 },
  terrassier: { 1: 5, 2: 3, 3: 3, 4: 3, 5: 3 },
  paysagiste: { 1: 9, 2: 3, 3: 5, 4: 4, 5: 5 },
};

/** Total de la flotte cible. */
export const FLEET_TARGET_TOTAL = Object.values(FLEET_TARGET).reduce(
  (total, sectors) => total + Object.values(sectors).reduce((a, b) => a + b, 0),
  0,
);
