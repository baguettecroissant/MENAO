/**
 * Mur de la maison de chaque métier (pages métier, F-03) : on arrive devant chez l'artisan comme
 * on a quitté la page de son métier. Pour le site et l'application. Trois composantes « r g b ».
 */
const TRADE_WALLS: Partial<Record<string, string>> = {
  carreleur: "239 233 222",
  climaticien: "241 235 226",
  couvreur: "251 206 148",
  electricien: "250 216 134",
  etancheur: "158 178 192",
  facadier: "242 160 128",
  macon: "228 208 172",
  menuisier: "249 156 98",
  paysagiste: "245 222 190",
  peintre: "249 194 82",
  plaquiste: "210 210 172",
  plombier: "242 156 134",
  serrurier: "220 194 154",
  terrassier: "245 208 154",
};
/** Métier sans maison : l'enduit clair des pages sobres. */
const PLAIN = "243 218 180";

export const tradeWall = (code: string | null | undefined): string =>
  (code && TRADE_WALLS[code]) || PLAIN;

/** La même couleur en `#f3dab4` : barre d'état du téléphone, écrans de l'application. */
export const tradeWallHex = (code: string | null | undefined): string =>
  `#${tradeWall(code)
    .split(" ")
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")}`;
