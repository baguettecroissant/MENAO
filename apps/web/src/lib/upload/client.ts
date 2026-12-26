import {
  MAX_PDF_PAGE_IMAGES,
  MAX_UPLOAD_BYTES,
  PLAN_SOURCE_SIDE,
  PLAN_VIEW_SIDE,
  planScale,
  planTileGrid,
  type PlanTile,
  type SymbolZone,
  symbolZoneGrid,
  symbolZoneScale,
  TRACE_MAX_PIXELS,
} from "@menao/core";
import type { ImagePage } from "@menao/cad/image-pdf";
import { createClient } from "@/lib/supabase/client";
import {
  drawPage,
  lightPage,
  lightScale,
  MAX_CANVAS_PIXELS,
  openPdf,
  reduced,
  release,
  viewScale,
} from "./plan-pdf";

/**
 * Dépose un fichier brut dans « uploads/<userId>/<uuid> ». Il sera vérifié puis rangé par
 * l'Edge Function process-upload (via une Server Action) ; le navigateur n'écrit jamais
 * dans les espaces définitifs.
 */
export async function uploadRaw(userId: string, file: Blob): Promise<string | null> {
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) return null;
  const path = `${userId}/${crypto.randomUUID()}`;
  const { error } = await createClient()
    .storage.from("uploads")
    .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  return error ? null : path;
}

/**
 * Redimensionne une photo dans le navigateur (côté le plus long ≤ maxSide) et la réencode
 * en JPEG : fichier plus léger (spec §4.4) et sans métadonnées. L'orientation EXIF est
 * appliquée par createImageBitmap. Les métadonnées sont de toute façon retirées côté serveur.
 * Logos : PNG, pour garder la transparence (en JPEG, le fond transparent deviendrait noir).
 * `square` (photo de profil, affichée dans un cercle) : une photo presque carrée est recadrée au
 * centre ; un logo ou un bandeau est gardé entier, centré sur un carré avec une marge, pour que le
 * cercle ne le coupe jamais.
 */
export async function resizeImage(
  file: File,
  maxSide: number,
  {
    type = "image/jpeg",
    quality = 0.85,
    square = false,
  }: { type?: "image/jpeg" | "image/png"; quality?: number; square?: boolean } = {},
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const { width, height } = bitmap;
  const ratio = width / height;
  if (square && ratio >= 0.8 && ratio <= 1.25) {
    const crop = Math.min(width, height);
    canvas.width = canvas.height = Math.min(maxSide, crop);
    context?.drawImage(
      bitmap,
      (width - crop) / 2,
      (height - crop) / 2,
      crop,
      crop,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  } else if (square) {
    const side = Math.min(maxSide, Math.max(width, height));
    canvas.width = canvas.height = side;
    if (context && type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, side, side);
    }
    const scale = (side * 0.88) / Math.max(width, height);
    context?.drawImage(
      bitmap,
      (side - width * scale) / 2,
      (side - height * scale) / 2,
      width * scale,
      height * scale,
    );
  } else {
    const scale = Math.min(1, maxSide / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Encodage impossible"))),
      type,
      quality,
    ),
  );
}

export type PlanView = { blob: Blob; tile: Pick<PlanTile, "col" | "row" | "cols" | "rows"> | null };

/**
 * Photo d'un plan préparée pour la lecture haute définition (F-159, ADR 0325) : la vue d'ensemble
 * (2 400 px au plus), puis les zones agrandies qui se chevauchent quand la photo est plus grande
 * que ce que le modèle lit en une image. La grille vient de packages/core ; rien n'est agrandi.
 */
export async function planViews(file: File, quality = 0.85): Promise<PlanView[]> {
  const bitmap = await createImageBitmap(file);
  const encode = (sx: number, sy: number, sw: number, sh: number, maxSide: number) => {
    // Jamais plus de pixels que le modèle n'en lit sans réduire l'image : les contours qu'il trace
    // sont alors exprimés dans les pixels de ce fichier (ADR 0326).
    const scale = Math.min(planScale(sw, sh, maxSide), Math.sqrt(TRACE_MAX_PIXELS / (sw * sh)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    }
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Encodage impossible"))),
        "image/jpeg",
        quality,
      ),
    );
  };
  const { width, height } = bitmap;
  // Grille calculée sur la photo ramenée à 6 400 px au plus, appliquée à ses pixels d'origine.
  const kept = planScale(width, height, PLAN_SOURCE_SIDE);
  const views: PlanView[] = [
    { blob: await encode(0, 0, width, height, PLAN_VIEW_SIDE), tile: null },
  ];
  for (const t of planTileGrid(Math.round(width * kept), Math.round(height * kept))) {
    views.push({
      blob: await encode(t.x / kept, t.y / kept, t.w / kept, t.h / kept, PLAN_VIEW_SIDE),
      tile: { col: t.col, row: t.row, cols: t.cols, rows: t.rows },
    });
  }
  bitmap.close();
  return views;
}

/** Zone agrandie d'une image de plan, pour la seconde lecture des symboles (ADR 0338). */
export type SymbolZoneView = { zone: SymbolZone; blob: Blob };

const jpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/**
 * Zones agrandies d'une image : `source` (photo d'origine ou page rendue plus nette) de
 * `sourceWidth` pixels de large, découpée selon la grille calculée sur l'image du plan
 * (`viewWidth` × `viewHeight`, celle que lisent le modèle et les tracés). Chaque zone garde son
 * rectangle en pixels de l'image du plan : les symboles lus y sont ramenés.
 */
async function zonesOf(
  source: CanvasImageSource,
  sourceWidth: number,
  viewWidth: number,
  viewHeight: number,
  quality: number,
): Promise<SymbolZoneView[]> {
  const ratio = sourceWidth / viewWidth;
  const out: SymbolZoneView[] = [];
  for (const zone of symbolZoneGrid(viewWidth, viewHeight)) {
    const scale = symbolZoneScale(zone.w, zone.h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(zone.w * scale));
    canvas.height = Math.max(1, Math.round(zone.h * scale));
    const context = canvas.getContext("2d");
    if (!context) continue;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(
      source,
      zone.x * ratio,
      zone.y * ratio,
      zone.w * ratio,
      zone.h * ratio,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const blob = await jpeg(canvas, quality);
    if (blob) out.push({ zone, blob });
  }
  return out;
}

/**
 * Zones agrandies d'une photo de plan (ADR 0338), calées sur sa vue d'ensemble (même calcul que
 * `planViews`). Liste vide si la photo est illisible.
 */
export async function photoSymbolZones(file: File, quality = 0.85): Promise<SymbolZoneView[]> {
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const scale = Math.min(
      planScale(width, height, PLAN_VIEW_SIDE),
      Math.sqrt(TRACE_MAX_PIXELS / (width * height)),
    );
    const zones = await zonesOf(
      bitmap,
      width,
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
      quality,
    );
    bitmap.close();
    return zones;
  } catch {
    return [];
  }
}

/**
 * Pages d'un PDF de plans rendues en images dans le navigateur (F-159 lot 4, ADR 0328) : une page
 * peut alors être tracée, affichée avec ses contours et mesurée à la main, comme une photo. Chaque
 * image tient dans ce que le modèle lit sans la réduire. Un PDF illisible ou protégé rend une liste
 * vide : le PDF reste lu normalement.
 *
 * Avec `light` (F-411, ADR 0580), le fichier est aussi réécrit plus léger, avec les seules pages
 * gardées : les numéros des images sont alors ceux du fichier réécrit.
 */
export async function pdfPageViews(
  file: File,
  {
    quality = 0.85,
    zonePages = 0,
    maxPages = MAX_PDF_PAGE_IMAGES,
    light = null,
    onPage,
  }: {
    quality?: number;
    /** Pages découpées aussi en zones agrandies (seconde lecture des symboles, ADR 0338). */
    zonePages?: number;
    maxPages?: number | undefined;
    /** Pages gardées et poids permis pour chacune. */
    light?: { pages: readonly number[]; budget: number } | null;
    /** Une page de plus est prête. */
    onPage?: () => void;
  } = {},
): Promise<{
  views: { page: number; blob: Blob; zones: SymbolZoneView[] }[];
  /** Pages du PDF, y compris celles qui n'ont pas d'image ; 0 si le PDF est illisible. */
  pageCount: number;
  /** Fichier réécrit ; absent sans `light`, ou si une page n'a pas pu l'être. */
  pdf?: File;
}> {
  try {
    const { doc, close } = await openPdf(file);
    const views: { page: number; blob: Blob; zones: SymbolZoneView[] }[] = [];
    const numbers = light
      ? light.pages
      : Array.from({ length: Math.min(doc.numPages, maxPages) }, (_, i) => i + 1);
    const pageCount = light ? light.pages.length : doc.numPages;
    const rewritten: ImagePage[] = [];
    for (const [i, number] of numbers.entries()) {
      const page = await doc.getPage(number);
      const scale = viewScale(page);
      const pixels = page.getViewport({ scale });
      const withView = i < maxPages;
      // Zones : la page rendue plus nette (le PDF est vectoriel), découpée selon la grille.
      const sharp =
        withView && i < zonePages
          ? scale * Math.min(3, Math.sqrt(MAX_CANVAS_PIXELS / (pixels.width * pixels.height)))
          : 0;
      let canvas: HTMLCanvasElement | null = null;
      let hi: HTMLCanvasElement | null = null;
      let drawn: HTMLCanvasElement | null = null;
      if (light) {
        // Une page lourde est longue à dessiner : une seule fois, au plus grand, puis réduite.
        const top = Math.max(lightScale(page, light.budget), withView ? scale : 0, sharp);
        drawn = await drawPage(page, top);
        const copy = await lightPage(page, drawn, light.budget);
        if (copy) rewritten.push(copy);
        if (withView) canvas = reduced(drawn, Math.floor(pixels.width), Math.floor(pixels.height));
        if (sharp) hi = drawn;
      } else {
        canvas = await drawPage(page, scale);
        if (sharp) hi = await drawPage(page, sharp);
      }
      const blob = canvas && (await jpeg(canvas, quality));
      const zones =
        canvas && hi ? await zonesOf(hi, hi.width, canvas.width, canvas.height, quality) : [];
      if (blob) views.push({ page: i + 1, blob, zones });
      release(canvas, hi, drawn);
      page.cleanup();
      onPage?.();
    }
    await close();
    if (!light || rewritten.length < light.pages.length) return { views, pageCount };
    const { writeImagePdf } = await import("@menao/cad/image-pdf");
    const bytes = writeImagePdf(rewritten);
    return {
      views,
      pageCount,
      pdf: new File([bytes], file.name, { type: "application/pdf" }),
    };
  } catch {
    return { views: [], pageCount: 0 };
  }
}

/**
 * Retire un fichier brut de « uploads » quand il ne sera pas envoyé : document remplacé après sa
 * lecture automatique (ADR 0176). Sans conséquence si process-upload l'a déjà retiré.
 */
export async function discardRaw(path: string): Promise<void> {
  await createClient().storage.from("uploads").remove([path]);
}
