import { canOpen, type AdminAccess } from "@/lib/admin/views/access";
import { adminViewSpec } from "@/lib/admin/views/specs";
import { argentScreens } from "./registry-argent";
import { artisansScreens } from "./registry-artisans";
import { equipeScreens } from "./registry-equipe";
import { pilotageScreens } from "./registry-pilotage";
import { suiviScreens } from "./registry-suivi";
import type { AdminScreenDef } from "./types";

/**
 * Écrans de l'administration affichés par le navigateur (ADR 0419). Dans chaque groupe, une
 * adresse fixe passe avant le modèle qui pourrait la prendre (`artisans/inscriptions` avant
 * `artisans/[id]`, qui n'accepte de toute façon qu'un identifiant).
 */
export const ADMIN_SCREENS: readonly AdminScreenDef[] = [
  ...suiviScreens,
  ...artisansScreens,
  ...argentScreens,
  ...equipeScreens,
  ...pilotageScreens,
];

const accessOf = (screen: AdminScreenDef): AdminAccess =>
  screen.view ? adminViewSpec(screen.view).access : (screen.access ?? "admin");

/** Écrans ouverts à un rôle ; les autres adresses gardent la page du serveur (et sa garde). */
export const adminScreensFor = (role: string) =>
  ADMIN_SCREENS.filter((screen) => canOpen(accessOf(screen), role));
