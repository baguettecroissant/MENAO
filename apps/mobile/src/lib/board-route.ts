import { router, type Href } from "expo-router";

export const BOARD_PATH = "/pro-prepare";

/**
 * Ce que l'assistante a préparé, sa journée (F-483), ou ce que son appel laisse à valider (`pret`,
 * F-510). `chantier` : celui qui était à l'écran, rendu
 * à la discussion ensuite. `replace` : à la place de la discussion, comme les fenêtres du site.
 */
export function openBoard(
  view: "pile" | "journal" | "pret",
  { chantier, replace = false }: { chantier?: string | undefined; replace?: boolean } = {},
): void {
  const params = [view !== "pile" && `vue=${view}`, chantier && `chantier=${chantier}`]
    .filter(Boolean)
    .join("&");
  router[replace ? "replace" : "push"](`${BOARD_PATH}${params && `?${params}`}` as Href);
}
