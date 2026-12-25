import { isSigningOut } from "@/lib/auth/signing-out";
import type { AdminViews } from "./views";
import type { AdminViewKind } from "./views/specs";

/**
 * Écran de l'administration à lire : `id` d'une fiche, `search` les paramètres d'adresse retenus
 * par la vue (`pickSearch`).
 */
export type AdminRef = { kind: AdminViewKind; id?: string; search?: string };

/** Vues lues, rangées par `adminRefKey`. */
export type LoadedAdminViews = Partial<Record<string, AdminViews[AdminViewKind]>>;

/** Nom d'une vue dans une réponse de `fetchAdminViews`. */
export const adminRefKey = (ref: AdminRef) => `${ref.kind}|${ref.id ?? ""}|${ref.search ?? ""}`;

/** Adresse de lecture des vues (`app/admin/vues/route.ts`). */
export const ADMIN_VIEWS_PATH = "/admin/vues";

/**
 * Lecture de vues par une simple requête, pas par une action serveur (file du routeur de Next,
 * adresse courante : ADR 0417).
 */
export async function fetchAdminViews(refs: readonly AdminRef[]): Promise<LoadedAdminViews> {
  const response = await fetch(ADMIN_VIEWS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refs }),
    cache: "no-store",
  });
  // Session expirée ou double authentification à refaire : la page rechargée mène où il faut.
  // Pas pendant une déconnexion : cette lecture d'avance n'a plus de session, et la page rechargée
  // mènerait à la connexion au lieu de l'accueil (F-326).
  if (response.status === 401 || response.redirected) {
    if (!isSigningOut()) window.location.reload();
    throw new Error("Session expirée");
  }
  if (!response.ok) throw new Error(`Lecture impossible (${response.status})`);
  return (await response.json()) as LoadedAdminViews;
}
