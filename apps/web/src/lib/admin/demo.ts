import "server-only";
import { cookies } from "next/headers";

/**
 * Mode démonstration de l'administration (ADR 0423) : un admin peut remplacer les données de
 * certains écrans par des exemples fictifs, le temps d'une présentation. Rien n'est écrit en base ;
 * tant que le mode est actif, aucun enregistrement n'est accepté.
 */
export const ADMIN_DEMO_COOKIE = "menao_admin_demo";

/**
 * Pastilles du menu en démonstration : les compteurs des listes fictives (appels à passer, dossiers en vérification,
 * renouvellements et contrôles à faire, tickets à traiter, candidatures à traiter).
 */
export const ADMIN_DEMO_BADGES = {
  appels: 4,
  dossiers: 7,
  conformite: 10,
  tickets: 17,
  candidates: 6,
};

/** Le mode démonstration est-il actif dans ce navigateur ? (Réservé aux admins par les appelants.) */
export async function adminDemoActive(): Promise<boolean> {
  return (await cookies()).get(ADMIN_DEMO_COOKIE)?.value === "1";
}
