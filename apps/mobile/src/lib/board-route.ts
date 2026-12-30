import { router, type Href } from "expo-router";

/**
 * Ce que l'assistante a préparé, ou sa journée (F-483). `chantier` : celui qui était à l'écran, rendu
 * à la discussion ensuite. `replace` : à la place de la discussion, comme les fenêtres du site.
 */
export function openBoard(
  view: "pile" | "journal",
  { chantier, replace = false }: { chantier?: string | undefined; replace?: boolean } = {},
): void {
  const params = [view === "journal" && "vue=journal", chantier && `chantier=${chantier}`]
    .filter(Boolean)
    .join("&");
  router[replace ? "replace" : "push"](`/pro-prepare${params && `?${params}`}` as Href);
}
