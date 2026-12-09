/**
 * Titre court d'une demande ou d'un chantier (points 14, 120 et P2-52 du test de A à Z, F-266) :
 * le résumé de l'analyse (une phrase de 200 caractères au plus) remplissait les cartes, la fiche
 * de l'artisan et ses notifications. On garde la première phrase, coupée à une articulation
 * naturelle (virgule, « avec », « dans »…) quand elle est trop longue, sinon au dernier mot.
 *
 * Autonome (aucun import) : ce fichier est aussi chargé par Deno, à travers les e-mails.
 */
export const SHORT_TITLE_MAX = 60;

// Articulations où un titre peut s'arrêter : ce qui suit précise, le titre garde l'essentiel.
const BREAKS =
  /,\s|\s[-–]\s|\s(?:avec|dans|pour|afin|ainsi que|et|à|au|aux|en|sur|sous|chez|depuis|suite à|car|qui|dont)\s/g;
// Une coupure trop tôt laisse un titre vide de sens.
const MIN_KEPT = 20;

export function shortTitle(text: string, max = SHORT_TITLE_MAX): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const first = (clean.split(/[.!?;]\s/)[0] ?? clean).replace(/[.;:]+$/, "").trim();
  if (first.length <= max) return first;
  const head = first.slice(0, max + 1);
  let cut = -1;
  for (const match of head.matchAll(BREAKS)) {
    if (match.index >= MIN_KEPT && match.index <= max) cut = match.index;
  }
  if (cut > 0) return first.slice(0, cut).replace(/[,\s]+$/, "");
  const space = head.lastIndexOf(" ", max - 1);
  return `${first.slice(0, space > MIN_KEPT ? space : max - 1).replace(/[,\s]+$/, "")}…`;
}
