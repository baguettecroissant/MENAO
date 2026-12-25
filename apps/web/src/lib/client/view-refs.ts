import { isSigningOut } from "@/lib/auth/signing-out";
import type { ClientViewKind, ClientViews } from "./views";

/** Écran de l'espace client à lire ; `id` pour une fiche. */
export type ClientRef = { kind: ClientViewKind; id?: string };

/** Vues lues, rangées par `kind` ou `kind:id`. */
export type LoadedClientViews = Partial<Record<string, ClientViews[ClientViewKind]>>;

/** Adresse de lecture des vues (`app/mon-espace/vues/route.ts`). */
export const CLIENT_VIEWS_PATH = "/mon-espace/vues";

/**
 * Lecture de vues par une simple requête, pas par une action serveur : les actions passent par la
 * file du routeur de Next, derrière celles du particulier, et partent vers l'adresse courante. Après
 * une action qui redirige ailleurs (signature, paiement), une lecture restée dans la file partait
 * vers le prestataire (ADR 0417).
 */
export async function fetchClientViews(refs: readonly ClientRef[]): Promise<LoadedClientViews> {
  const response = await fetch(CLIENT_VIEWS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refs }),
    cache: "no-store",
  });
  // Session expirée : la page rechargée mène à la connexion (proxy), puis y revient.
  // Pas pendant une déconnexion : cette lecture d'avance n'a plus de session, et la page rechargée
  // mènerait à la connexion au lieu de l'accueil (F-326).
  if (response.status === 401 || response.redirected) {
    if (!isSigningOut()) window.location.reload();
    throw new Error("Session expirée");
  }
  if (!response.ok) throw new Error(`Lecture impossible (${response.status})`);
  return (await response.json()) as LoadedClientViews;
}
