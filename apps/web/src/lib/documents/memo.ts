import {
  type CctpArticle,
  firstOfMonth,
  memoLastDay,
  memoMethod,
  memoPlanning,
  memoRequirements,
  memoStandards,
  type MemoLine,
  type MemoLot,
} from "@menao/core";
import type { DocxImage } from "@menao/documents/docx";
import type { MemoPayload } from "@/lib/artisan/tender-memo";
import { fr } from "@/i18n/fr";

export type { MemoPayload };

export async function readMemo(tenderId: string): Promise<MemoPayload> {
  const response = await fetch(`/pro/demandes/appels-offres/${tenderId}/memoire`);
  if (!response.ok) throw new Error("mémoire indisponible");
  return (await response.json()) as MemoPayload;
}

export type MemoChoices = {
  workers: number;
  team: string;
  equipment: string[];
  /** Un chantier par ligne. */
  references: string;
  startsOn: string;
  /** Lots à défendre, avec leur durée ; null : à écrire dans Word. */
  lots: { lot: MemoLot; days: number | null }[];
};

const LARGEST = 1200;

/** Image réduite, remise droite et lisible par Word, qui ne connaît ni le WebP ni l'AVIF. */
async function pictureOf(url: string, type: "png" | "jpeg"): Promise<DocxImage> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("image illisible");
  const address = URL.createObjectURL(await response.blob());
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const scale = Math.min(1, LARGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const width = (canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)));
    const height = (canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image illisible");
    if (type === "jpeg") {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, `image/${type}`, 0.85),
    );
    if (!blob) throw new Error("image illisible");
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type, width, height };
  } finally {
    URL.revokeObjectURL(address);
    // Safari garde la mémoire d'un canvas tant qu'il n'est pas vidé.
    canvas.width = canvas.height = 0;
  }
}

const dateLong = (iso: string) =>
  firstOfMonth(
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    }),
  );

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type CctpPlace = { article: CctpArticle; page: number | null };
/** Pièces écrites du dossier, et l'article qui décrit chaque poste. */
export type MemoCctp = {
  articles: readonly CctpArticle[];
  articleOf: (lineId: string) => CctpPlace | undefined;
};

/** Texte des lots défendus : un CCTP « tous corps d'état » cite les normes de chaque métier. */
function writtenFor(lines: readonly MemoLine[], cctp: MemoCctp): string {
  const lots = new Set(lines.flatMap((line) => cctp.articleOf(line.id)?.article.lot ?? []));
  return cctp.articles
    .filter((article) => lots.size === 0 || (article.lot !== null && lots.has(article.lot)))
    .map((article) => `${article.title}\n${article.text}`)
    .join("\n");
}

/** Mémoire technique (F-401), écrit dans le navigateur ; `todos` : passages laissés à l'artisan. */
export async function buildMemo(
  payload: MemoPayload,
  choices: MemoChoices,
  cctp: MemoCctp,
): Promise<{ file: File; todos: number }> {
  const { renderMemoDocx } = await import("@menao/documents/memo-docx");
  const kept = new Set(choices.lots.map(({ lot }) => lot.key));
  const lines = payload.lines.filter((line) => kept.has(line.lot?.trim() ?? ""));
  const planning = memoPlanning(choices.lots.map(({ lot, days }) => ({ name: lot.name, days })));
  const { rows: requirements, more } = memoRequirements(lines, cctp.articleOf);
  // Une photo illisible ne prive pas l'artisan de son mémoire.
  const pictures = await Promise.all([
    payload.logoUrl ? pictureOf(payload.logoUrl, "png").catch(() => null) : null,
    ...payload.photoUrls.map((url) => pictureOf(url, "jpeg").catch(() => null)),
  ]);
  const [logo = null, ...photos] = pictures;
  const known = planning.rows.every((row) => row.days !== null);
  const { bytes, todos } = renderMemoDocx(
    {
      project: payload.project,
      company: payload.company,
      team: { workers: choices.workers, text: choices.team },
      equipment: choices.equipment,
      references: choices.references
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      lots: choices.lots.map(({ lot, days }) => ({ ...lot, days, ...memoMethod(lot) })),
      planning,
      dates: choices.startsOn
        ? {
            from: dateLong(choices.startsOn),
            to:
              planning.days > 0 && known
                ? dateLong(memoLastDay(choices.startsOn, planning.days))
                : null,
          }
        : null,
      rooms: payload.rooms,
      requirements,
      moreRequirements: more,
      standards: memoStandards(lines, writtenFor(lines, cctp)),
      colors: payload.colors,
    },
    { logo, photos: photos.filter((photo) => photo !== null) },
  );
  const name = payload.project.name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .trim()
    .slice(0, 80);
  return {
    file: new File([new Uint8Array(bytes)], `${fr.pro.tenders.memo.title} - ${name}.docx`, {
      type: DOCX,
    }),
    todos,
  };
}
