/** Un plan de la ville : sa bande dans l'image d'origine, sa place dans la planche, ses distances. */
export type Plate = {
  name: string;
  /** Lignes couvertes dans l'image calculée. */
  top: number;
  bottom: number;
  /** Première ligne dans la planche. */
  at: number;
  /** Maillage : colonnes et rangées de mailles. */
  cols: number;
  rows: number;
  /** Inverse des distances, de la plus grande à la plus petite distance. */
  range: readonly [number, number];
};
export type PlateSet = {
  width: number;
  height: number;
  focal: number;
  cx: number;
  cy: number;
  /** Hauteur de la planche. */
  atlas: number;
  /** Ombre du téléphone, à demi-taille : lignes par plan et par moment. */
  shade: {
    height: number;
    facadesDay: readonly [number, number];
    objectsDay: readonly [number, number];
    facadesNight: readonly [number, number];
  };
  plates: readonly Plate[];
  /** Repères sur les toits : place dans l'espace, en mètres. */
  pins: readonly (readonly [number, number, number])[];
};
