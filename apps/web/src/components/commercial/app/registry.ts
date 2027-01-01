import { artisansScreens } from "./registry-artisans";
import { demarrerScreens } from "./registry-demarrer";
import { equipeScreens } from "./registry-equipe";
import { journeeScreens } from "./registry-journee";
import { outilsScreens } from "./registry-outils";
import { resultatsScreens } from "./registry-resultats";
import { terrainScreens } from "./registry-terrain";
import type { CommercialScreenDef } from "./types";

/**
 * Écrans de l'espace commercial affichés par le navigateur (ADR 0418). Dans chaque groupe, une
 * adresse fixe passe avant le modèle qui pourrait la prendre (`guide/entrainement` avant
 * `guide/[slug]`).
 */
export const COMMERCIAL_SCREENS: readonly CommercialScreenDef[] = [
  ...terrainScreens,
  ...resultatsScreens,
  ...outilsScreens,
  ...journeeScreens,
  ...demarrerScreens,
  ...artisansScreens,
  ...equipeScreens,
];
