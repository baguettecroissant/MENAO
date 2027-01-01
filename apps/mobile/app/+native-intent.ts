import { askToTalk, isTalkLink } from "@/lib/shortcuts";

/**
 * Lien reçu du téléphone. « Parler à Manon » (F-510) ne s'ouvre pas tout de suite : la demande attend
 * le compte et l'accueil, pour qu'un retour mène quelque part. Les autres suivent leur chemin.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!isTalkLink(path)) return path;
  askToTalk();
  return initial ? "/" : null;
}
