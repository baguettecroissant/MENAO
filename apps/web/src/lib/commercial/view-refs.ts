import type { CommercialViewKind, CommercialViews } from "./views";

/** Écran de l'espace commercial à lire ; `id` : le `[id]` ou le `[slug]` d'une fiche. */
export type CommercialRef = { kind: CommercialViewKind; id?: string };

/** Vues lues, rangées par `kind` ou `kind:id`. */
export type LoadedCommercialViews = Partial<Record<string, CommercialViews[CommercialViewKind]>>;

/** Adresse de lecture des vues (`app/commercial/vues/route.ts`). */
export const COMMERCIAL_VIEWS_PATH = "/commercial/vues";

/**
 * Lecture de vues par une simple requête, pas par une action serveur : les actions passent par la
 * file du routeur de Next, derrière celles du commercial, et partent vers l'adresse courante (une
 * lecture restée dans la file après une redirection vers un autre site partait vers ce site, ADR
 * 0417).
 */
export async function fetchCommercialViews(
  refs: readonly CommercialRef[],
): Promise<LoadedCommercialViews> {
  const response = await fetch(COMMERCIAL_VIEWS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refs }),
    cache: "no-store",
  });
  // Session expirée ou démo fermée : la page rechargée mène où il faut (proxy, page du serveur).
  if (response.redirected) {
    window.location.reload();
    throw new Error("Session expirée");
  }
  if (!response.ok) throw new Error(`Lecture impossible (${response.status})`);
  return (await response.json()) as LoadedCommercialViews;
}
