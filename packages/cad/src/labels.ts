import { distance } from "./geometry";
import { textCenter } from "./text";
import type { CadShape, CadText, Pt } from "./types";

/** Nom d'une pièce lu dans le dessin, avec la surface écrite par l'architecte s'il y en a une. */
export type RoomLabel = {
  name: string;
  at: Pt;
  height: number;
  writtenM2: number | null;
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Débuts des noms de pièces et de locaux des plans français. */
const ROOM =
  /^(?:\d{1,2}[.\- ]*)?(?:sejour|salon|cuisine|cuis\b|kitchenette|coin (?:repas|cuisine|nuit)|chambre|chb?r?\b\.?|suite|salle|sdb\b|sdd\b|sde\b|s\. ?d\. ?[bde]|s\. ?de ?b|s\. ?d'?eau|bains?\b|douche|w\.? ?c\b|wc|toilette|sanitaire|entree|hall|sas\b|degagement|deg[gt]?\b|dgt\b|couloir|circulation|palier|cellier|buanderie|lingerie|garage|box\b|bureau|dressing|dress\b|placard|plac?\b|pl\b|rangement|rgt\b|rang\b|terrasse|balcon|loggia|veranda|patio|porche|cave|sous-sol|combles?|grenier|mezzanine|bibliotheque|office\b|arriere-cuisine|souillarde|local\b|locaux|technique|chaufferie|reserve|stock|depot|atelier|magasin|boutique|accueil|attente|reunion|open space|vestiaire|archives?|laboratoire|infirmerie|piece|studio|alcove|escalier|cage d'escalier|abri|piscine|spa\b|hammam|sauna|jacuzzi|gaine|jeux|cinema|sport)/;

/** Mots qui ressemblent à une pièce mais décrivent autre chose (légende, titre de plan). */
const NOT_ROOM =
  /\b(plan|coupe|facade|elevation|detail|echelle|ech\.?|legende|niveau|maitre|architecte|projet|date|indice|page|surface habitable|total|tableau|nomenclature|hauteur|hsp|allege|porte de|vers|voir|selon)\b/;

const AREA = /(?:^|[^\d.,])(\d{1,4}(?:[.,]\d{1,3})?)\s*m\s*(?:²|2\b|\^2)/i;

/** Surface annoncée sans unité : « S = 29.40 », « SURF : 12,5 ». */
const BARE_AREA = /(?:^|\s)(?:s|sh|shab|surf(?:ace)?)\.?\s*[:=]\s*(\d{1,4}[.,]\d{1,2})(?![\d.,])/i;

/** Surface écrite dans un texte (« 29,40 m² »), en m². */
export function writtenArea(text: string): number | null {
  const m = AREA.exec(text) ?? BARE_AREA.exec(text);
  const value = m?.[1] ? Number(m[1].replace(",", ".")) : NaN;
  return value >= 0.3 && value <= 5000 ? value : null;
}

/** Nom de pièce d'un texte, sans la surface ; null si ce n'en est pas un. */
export function roomName(text: string): string | null {
  const name = text
    .replace(/(?:s(?:urf(?:ace)?)?|sh|shab)\s*[:=]?\s*(?=\d)/gi, " ")
    .replace(/\d{1,4}(?:[.,]\d{1,3})?\s*m\s*(?:²|2\b|\^2)/gi, " ")
    .replace(/[|:;=]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–.]+|[\s\-–.]+$/g, "")
    .trim();
  if (name.length < 2 || name.length > 40) return null;
  const folded = fold(name);
  return ROOM.test(folded) && !NOT_ROOM.test(folded) ? name : null;
}

/** Noms de pièces du dessin, chacun avec la surface écrite dans le même texte ou juste à côté. */
export function roomLabels(shapes: readonly CadShape[]): RoomLabel[] {
  const texts = shapes.filter((s): s is CadText => s.kind === "text" && !s.soft);
  const labels: RoomLabel[] = [];
  const areas: { at: Pt; height: number; m2: number; used: boolean }[] = [];
  for (const t of texts) {
    const joined = t.lines.filter(Boolean).join(" ");
    const m2 = writtenArea(joined);
    // Nom : les premières lignes, avant la surface et les revêtements.
    const name =
      roomName(
        t.lines
          .filter((l) => l && writtenArea(l) === null)
          .slice(0, 2)
          .join(" "),
      ) ??
      roomName(t.lines.find(Boolean) ?? "") ??
      roomName(joined);
    if (name) labels.push({ name, at: textCenter(t), height: t.height, writtenM2: m2 });
    else if (m2 !== null) areas.push({ at: textCenter(t), height: t.height, m2, used: false });
  }
  // Surface écrite dans un texte séparé : la plus proche, à quelques hauteurs de texte.
  const pairs = labels
    .flatMap((label) =>
      label.writtenM2 !== null
        ? []
        : areas.map((area) => ({ label, area, gap: distance(label.at, area.at) })),
    )
    .filter(({ label, area, gap }) => gap <= 6 * Math.max(label.height, area.height))
    .sort((a, b) => a.gap - b.gap);
  for (const { label, area } of pairs) {
    if (label.writtenM2 !== null || area.used) continue;
    label.writtenM2 = area.m2;
    area.used = true;
  }
  return labels;
}
