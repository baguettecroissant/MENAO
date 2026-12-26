// Gros dossiers de plans (F-411, ADR 0580). Un PDF d'architecte pèse souvent plus que ce que la
// lecture accepte : le navigateur le réécrit alors plus léger, une image nette par page et son
// texte par-dessus. Ce fichier dit quels fichiers alléger, et jusqu'où. Aucun import.

/**
 * Poids visé pour les PDF d'un dossier. Au-delà, préparer la lecture prend trop de mémoire pour le
 * serveur (mesuré : 20 Mo de plans, 278 Mo de mémoire, pour 256 Mo permis).
 */
export const PLAN_LIGHT_BYTES = 12 * 1024 * 1024;
/** Plus gros PDF ouvert dans le navigateur. */
export const PLAN_SOURCE_MAX_BYTES = 200 * 1024 * 1024;
/** Pages d'un PDF lues au plus en une fois par le modèle. */
export const PLAN_PDF_MAX_PAGES = 100;
/** Au-delà, l'artisan voit quelles pages sont gardées : MENAO n'en trace pas davantage. */
export const PLAN_PAGES_TO_PICK = 24;

/** En dessous, alléger un fichier ne ferait rien gagner. */
const WORTH_LIGHTENING = 1024 * 1024;
const MAX_PAGE_BYTES = 1_500 * 1024;
const MIN_PAGE_BYTES = 200 * 1024;

export type WeighedPlan = {
  bytes: number;
  /** Pages gardées ; null si le fichier ne s'ouvre pas. */
  pages: number | null;
  /** Dessin AutoCAD converti : ses mesures sont dans le fichier, il ne se réécrit jamais. */
  exact: boolean;
  /** L'artisan (ou MENAO) a laissé des pages de côté : le fichier se réécrit de toute façon. */
  picked: boolean;
};

/** Poids permis par page pour chaque fichier à réécrire ; null pour ceux qui partent tels quels. */
export function lightPlanBudgets(plans: readonly WeighedPlan[]): (number | null)[] {
  const heavy = plans.reduce((sum, p) => sum + p.bytes, 0) > PLAN_LIGHT_BYTES;
  const rewritten = plans.map(
    (p) =>
      !p.exact &&
      p.pages !== null &&
      p.pages > 0 &&
      (p.picked || (heavy && p.bytes > WORTH_LIGHTENING)),
  );
  const kept = plans.reduce((sum, p, i) => sum + (rewritten[i] ? 0 : p.bytes), 0);
  const pages = plans.reduce((sum, p, i) => sum + (rewritten[i] ? (p.pages ?? 0) : 0), 0);
  if (pages === 0) return plans.map(() => null);
  const share = Math.floor((PLAN_LIGHT_BYTES - kept) / pages);
  // D'autres fichiers prennent déjà la place : la page reste lisible, le total est vérifié à l'envoi.
  const budget = Math.min(
    MAX_PAGE_BYTES,
    kept > PLAN_LIGHT_BYTES / 2 ? Math.max(MIN_PAGE_BYTES, share) : share,
  );
  return rewritten.map((yes) => (yes ? budget : null));
}

export type LightPageStep = {
  /** Plus grand côté de l'image de la page, en pixels. */
  side: number;
  /** Qualité JPEG. */
  quality: number;
};

/** Essais, du plus net au plus léger ; `from` : poids par page à partir duquel l'essai vaut. */
const STEPS: readonly (LightPageStep & { from: number })[] = [
  { side: 4000, quality: 0.7, from: 900 * 1024 },
  { side: 3200, quality: 0.7, from: 450 * 1024 },
  { side: 2400, quality: 0.75, from: 0 },
  { side: 2400, quality: 0.55, from: 0 },
  { side: 1800, quality: 0.6, from: 0 },
  { side: 1800, quality: 0.45, from: 0 },
  { side: 1400, quality: 0.45, from: 0 },
];

/** Images à essayer pour une page, jusqu'à celle qui tient dans son poids. */
export const lightPageSteps = (bytes: number): LightPageStep[] =>
  STEPS.filter((s) => bytes >= s.from).map(({ side, quality }) => ({ side, quality }));

/** Page A4, en points ; un plan est plus grand, ou n'a presque pas de texte. */
const A4_AREA = 595 * 842 * 1.1;
const TEXT_PAGE_CHARS = 1800;

export type PageLook = { width: number; height: number; chars: number };

/**
 * Pages d'un PDF à garder d'office (numéros à partir de 1). Un dossier court est gardé entier ;
 * dans un gros dossier, les pages de texte (notice, descriptif) sont laissées de côté.
 */
export function suggestPlanPages(pages: readonly PageLook[]): number[] {
  const all = pages.map((_, i) => i + 1);
  if (pages.length <= PLAN_PAGES_TO_PICK) return all;
  const plans = all.filter((number) => {
    const page = pages[number - 1];
    return (
      page !== undefined && (page.width * page.height > A4_AREA || page.chars < TEXT_PAGE_CHARS)
    );
  });
  return (plans.length ? plans : all).slice(0, PLAN_PDF_MAX_PAGES);
}
