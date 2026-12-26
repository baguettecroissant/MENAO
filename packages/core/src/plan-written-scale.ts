// Échelle écrite dans le cartouche d'un plan PDF (F-413, ADR 0581) : « 1/50 », « 2 cm/m ». Une
// feuille PDF a une taille réelle ; avec l'échelle, elle donne les mètres. Aucun import.

/** Échelles d'usage dans le bâtiment et les terrains. */
const USUAL = new Set([
  5, 10, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 500, 750, 1000, 1250, 2000, 2500, 5000,
]);
/** Sans le mot « échelle » à côté, « 1/20 » ou « 1/10 » est souvent autre chose. */
const SURE = new Set([50, 100, 200, 250, 500, 1000, 2000, 2500, 5000]);

const NAMED = "(?:echelle|ech)[^a-z0-9]{0,6}";
const RATIO = "1 ?[/:] ?(\\d{1,4})(?= ?(?:e|eme|ieme)?(?:[^a-z0-9/.,]|$))";
const PER_METER = "(\\d+(?:[.,]\\d+)?) ?(mm|cm|m) ?(?:/|par|p\\.?) ?m(?![a-z0-9²³])";

/** Échelles d'un texte : dénominateur, et si le mot « échelle » le précède. */
function scalesIn(text: string): { scale: number; named: boolean }[] {
  const flat = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
  const found: { scale: number; named: boolean }[] = [];
  for (const m of flat.matchAll(new RegExp(`(^|[^0-9/.,:])(${NAMED})?${RATIO}`, "g"))) {
    found.push({ scale: Number(m[3]), named: !!m[2] });
  }
  for (const m of flat.matchAll(new RegExp(`(^|[^0-9/.,])(${NAMED})?${PER_METER}`, "g"))) {
    const unit = m[4] === "mm" ? 1 : m[4] === "cm" ? 10 : 1000;
    const paperMm = Number((m[3] ?? "").replace(",", ".")) * unit;
    if (paperMm > 0) found.push({ scale: Math.round(1000 / paperMm), named: !!m[2] });
  }
  return found.filter(({ scale }) => USUAL.has(scale));
}

/**
 * Échelle écrite sur une page, d'après ses textes ; null si aucune, ou si plusieurs se
 * contredisent. Celle que le mot « échelle » annonce l'emporte sur les autres.
 */
export function writtenScale(texts: readonly string[]): number | null {
  // Un PDF coupe souvent « Ech. 1/50 » en morceaux : la page se lit aussi d'un seul tenant.
  const all = [...texts.flatMap(scalesIn), ...scalesIn(texts.join(" "))];
  const named = all.filter((x) => x.named);
  const scales = new Set((named.length ? named : all).map((x) => x.scale));
  const [only] = scales;
  return scales.size === 1 && only && (named.length > 0 || SURE.has(only)) ? only : null;
}

const POINT_MM = 25.4 / 72;
/** Petit et grand côté des formats, en millimètres. */
const FORMATS: Record<string, readonly [number, number]> = {
  A0: [841, 1189],
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
};

/** Format d'une feuille PDF (taille en points), à 1 % près ; null pour une feuille hors format. */
export function paperFormat({ width, height }: { width: number; height: number }): string | null {
  const [short, long] = [width, height].sort((a, b) => a - b).map((side) => side * POINT_MM);
  if (!short || !long) return null;
  const near = (a: number, b: number) => Math.abs(a - b) <= b * 0.01;
  return Object.entries(FORMATS).find(([, [s, l]]) => near(short, s) && near(long, l))?.[0] ?? null;
}

/** Échelle (50 pour 1/50) et millimètres réels par pixel de l'image. */
export type WrittenScale = { scale: number; mmPerPx: number };

/**
 * Millimètres réels par pixel de l'image d'une page, d'après l'échelle écrite. null sans échelle
 * sûre, ou si le cartouche annonce un autre format que la feuille : le plan a été réduit.
 */
export function writtenScaleMmPerPx(
  texts: readonly string[],
  page: { width: number; height: number },
  imageWidth: number,
): WrittenScale | null {
  const scale = writtenScale(texts);
  if (!scale || page.width <= 0 || imageWidth <= 0) return null;
  const said = new Set(texts.flatMap((text) => text.match(/\bA[0-4]\b/g) ?? []));
  const real = paperFormat(page);
  if (said.size > 0 && real && !said.has(real)) return null;
  return { scale, mmPerPx: (page.width * POINT_MM * scale) / imageWidth };
}
