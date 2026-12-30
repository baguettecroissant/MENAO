import "server-only";
import { cookies } from "next/headers";

/**
 * Mode démonstration de l'administration (ADR 0423) : chaque membre de l'équipe peut remplacer les données de
 * l'administration par des exemples, pour voir à quoi elle ressemble une fois remplie. Rien n'est écrit en base ;
 * tant que le mode est actif, aucun enregistrement n'est accepté.
 */
export const ADMIN_DEMO_COOKIE = "menao_admin_demo";

/** Les données d'exemple sont-elles affichées dans ce navigateur ? (Équipe seulement, par les appelants.) */
export async function adminDemoActive(): Promise<boolean> {
  return (await cookies()).get(ADMIN_DEMO_COOKIE)?.value === "1";
}
