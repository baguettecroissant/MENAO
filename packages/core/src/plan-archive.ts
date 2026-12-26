// Dossier de consultation reçu en ZIP (F-411, ADR 0580) : parmi des dizaines de fichiers, ceux qui
// sont des plans, le DPGF, le CCTP, et le reste. D'après les noms seulement ; aucun import.

/** Lettres accentuées des ZIP faits sous Windows (page de code 850), entre 0x80 et 0x9F. */
const CP850 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒ";

/**
 * Nom d'un fichier dans un ZIP. Beaucoup d'outils n'écrivent pas l'encodage : les accents
 * reviennent en caractères de contrôle (Windows) ou en doubles lettres (UTF-8 non annoncé).
 */
export function zipEntryName(raw: string): string {
  const codes = Array.from(raw, (c) => c.charCodeAt(0));
  if (codes.every((c) => c < 0x80) || codes.some((c) => c > 0xff)) return raw;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(codes));
  } catch {
    return raw.replace(/[\u0080-\u009f]/g, (c) => CP850[c.charCodeAt(0) - 0x80] ?? c);
  }
}

const plain = (text: string) =>
  ` ${text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

const DPGF = / (c?dpgf|dqe|bpu|bordereau|detail estimatif|cadre de decomposition) /;
const CCTP = / (cctp|clauses techniques|descriptif) /;
const PLAN =
  / (plans?|coupes?|facades?|elevations?|niveaux?|etages?|rdc|rez|r ?[1-9]|sous sol|combles|toitures?|masse|situation|calepinages?|implantation|reseaux|electricite|plomberie|cvc|chauffage|details?|carnet|existant|projet) /;
const PAPER =
  / (ccap|ccag|ccp|rc|reglement|acte|ae|planning|calendrier|notice|rapport|diagnostics?|dc ?[1-4]|attestations?|pgc|sps|rict|etudes?|liste|sommaire|garde|courrier|avis|annexes?|amiante|plomb|photos?|charte|memoire) /;

/** Du fichier le plus sûr au moins sûr quand un plan existe en plusieurs formats. */
const FORMATS = ["dwg", "dxf", "pdf", "png", "jpg", "jpeg"];

export type SortedArchive = {
  /** Plans à lire, dans l'ordre des noms. */
  plans: string[];
  /** Même plan dans un format moins précis, laissé de côté. */
  twins: string[];
  dpgf: string[];
  cctp: string[];
  others: string[];
};

/** Trie les fichiers d'un ZIP d'après leur chemin. */
export function sortArchive(paths: readonly string[]): SortedArchive {
  const out: SortedArchive = { plans: [], twins: [], dpgf: [], cctp: [], others: [] };
  const plans: { path: string; key: string; format: number }[] = [];
  const byName = new Intl.Collator("fr", { numeric: true });
  for (const path of [...paths].sort(byName.compare)) {
    const name = path.split("/").at(-1) ?? "";
    // Dossiers et fichiers cachés du système.
    if (!name || name.startsWith(".") || path.startsWith("__MACOSX/")) continue;
    const dot = name.lastIndexOf(".");
    const extension = name.slice(dot + 1).toLowerCase();
    const title = plain(name.slice(0, dot));
    const format = FORMATS.indexOf(extension);
    const drawing = format === 0 || format === 1;
    if (!drawing && DPGF.test(title)) out.dpgf.push(path);
    else if (!drawing && CCTP.test(title)) out.cctp.push(path);
    else if (format < 0) out.others.push(path);
    else if (drawing || PLAN.test(title)) plans.push({ path, key: title, format });
    else if (PAPER.test(title)) out.others.push(path);
    // Nom neutre : un PDF est sans doute un plan, une image une photo du site.
    else if (extension === "pdf" || PLAN.test(plain(path)))
      plans.push({ path, key: title, format });
    else out.others.push(path);
  }
  for (const plan of plans) {
    const better = plans.some((p) => p.key === plan.key && p.format < plan.format);
    (better ? out.twins : out.plans).push(plan.path);
  }
  return out;
}

/**
 * Numéro du lot d'un fichier, d'après son nom puis le dossier où il est rangé ; null sans lot, ou
 * pour plusieurs lots à la fois.
 */
export function archiveLot(path: string): number | null {
  for (const part of path.split("/").reverse()) {
    const title = plain(part.replace(/\.[a-z0-9]{2,4}$/i, ""));
    if (/ (lots? (n )?\d+ (a|au|et) \d|tce|tous corps|commun) ?/.test(title)) return null;
    const found = / lots? ?(?:n |no |numero )?0*([1-9]\d?)[a-z]? /.exec(title);
    if (found) return Number(found[1]);
  }
  return null;
}

/**
 * Cahiers des charges à joindre à un DPGF : celui de son lot et ceux qui valent pour tous. Sans
 * numéro de lot sur le DPGF, tous.
 */
export function cctpForDpgf(cctp: readonly string[], dpgf: string): string[] {
  const lot = archiveLot(dpgf);
  if (lot === null) return [...cctp];
  return cctp.filter((path) => [null, lot].includes(archiveLot(path)));
}

/** Mots d'un nom de ZIP qui ne disent rien du projet. */
const FILLER =
  /^(dce|dossier|consultation|entreprises?|appel|offres?|ao|marche|pieces?|plans?|dpgf|cctp|de|des|du|la|le|les|d|zip|v ?\d+|ind(ice)?|d'?offres|[a-z]|\d{6,8}|\d{1,4}([-.]\d{1,4})+|copie|final|vf)$/i;

/** Nom de projet proposé d'après celui du ZIP : « DCE - Résidence Les Cigales.zip ». "" si rien. */
export function projectNameFromZip(file: string): string {
  const words = file
    .normalize("NFC")
    .replace(/\.zip$/i, "")
    .replace(/[_+]+/g, " ")
    .split(/\s+/);
  const empty = (word: string | undefined) => {
    if (/[()]/.test(word ?? "")) return false;
    const letters = (word ?? "").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
    return letters === "" || FILLER.test(letters.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  };
  // Seulement aux deux bouts : « Résidence de la Plage » garde ses petits mots.
  while (words.length && empty(words[0])) words.shift();
  while (words.length && empty(words.at(-1))) words.pop();
  const name = words.join(" ").replace(/^[^\p{L}\d(]+|[^\p{L}\d)]+$/gu, "");
  return /\p{L}{3}/u.test(name) ? name.slice(0, 160) : "";
}
