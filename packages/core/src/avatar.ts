/**
 * Image de la fiche d'un artisan (ADR 0355, 0357) : quand c'est un logo, son fichier porte un
 * préfixe. Tous les écrans qui montrent l'image (listes, messages, menus) reconnaissent ainsi un
 * logo à son seul chemin, sans colonne de plus dans chaque requête, et le montrent en entier au
 * lieu de le rogner en rond. Sans import : utilisé par les Edge Functions.
 */
export const LOGO_IMAGE_PREFIX = "logo-";

/** Nom de fichier d'un logo utilisé comme image de la fiche. */
export function logoImageName(fileName: string): string {
  return `${LOGO_IMAGE_PREFIX}${fileName}`;
}

/** Vrai si ce chemin de stockage, ou cette adresse publique, désigne un logo. */
export function isLogoImagePath(path: string | null | undefined): boolean {
  if (!path) return false;
  const file = path.split(/[?#]/)[0]?.split("/").pop() ?? "";
  return file.startsWith(LOGO_IMAGE_PREFIX);
}

/**
 * Image de son métier choisie par un artisan sans photo (F-471) : cinq images prêtes par métier.
 * Reconnue elle aussi à son nom de fichier, pour porter partout « Image d'illustration ».
 */
export const TRADE_IMAGE_PREFIX = "illustration-";
export const TRADE_IMAGE_COUNT = 5;

/** Métiers qui ont leurs images (public/images/metiers/choix). */
export const TRADE_IMAGE_CODES: readonly string[] = [
  "carreleur",
  "climaticien",
  "couvreur",
  "electricien",
  "etancheur",
  "facadier",
  "macon",
  "menuisier",
  "paysagiste",
  "peintre",
  "plaquiste",
  "plombier",
  "serrurier",
  "terrassier",
];

/** Images proposées pour un métier (« plombier-1 » à « plombier-5 ») ; aucune s'il n'en a pas. */
export function tradeImageChoices(tradeCode: string | null | undefined): string[] {
  if (!tradeCode || !TRADE_IMAGE_CODES.includes(tradeCode)) return [];
  return Array.from({ length: TRADE_IMAGE_COUNT }, (_, i) => `${tradeCode}-${i + 1}`);
}

export function isTradeImageChoice(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return tradeImageChoices(value.replace(/-\d+$/, "")).includes(value);
}

/** Nom du fichier rangé pour l'artisan. */
export function tradeImageName(choice: string, fileName: string): string {
  return `${TRADE_IMAGE_PREFIX}${choice}-${fileName}`;
}

/** Image choisie, d'après un chemin de stockage ou une adresse publique ; null pour le reste. */
export function tradeImageOf(path: string | null | undefined): string | null {
  const file = path?.split(/[?#]/)[0]?.split("/").pop() ?? "";
  if (!file.startsWith(TRADE_IMAGE_PREFIX)) return null;
  const choice = /^([a-z_]+-\d)-/.exec(file.slice(TRADE_IMAGE_PREFIX.length))?.[1];
  return isTradeImageChoice(choice) ? choice : null;
}
