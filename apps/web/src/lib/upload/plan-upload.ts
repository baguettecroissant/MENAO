import {
  lightPlanBudgets,
  MAX_PDF_PAGE_IMAGES,
  MAX_PLAN_BYTES,
  MAX_SYMBOL_ZONE_IMAGES,
  MAX_TILES_PER_READING,
  PLAN_SOURCE_MAX_BYTES,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { drawingPdf, isDrawing, readDrawing } from "@/lib/cad";
import { createClient } from "@/lib/supabase/client";
import { pdfPageViews, photoSymbolZones, planViews } from "./client";
import { isLockedPdf, type PlanPdfInfo, readPlanPdf } from "./plan-pdf";

/**
 * Plans d'un appel d'offres, du choix du fichier au dossier privé de l'entreprise (tender-files) :
 * dessin AutoCAD converti en PDF, pages de PDF rendues en images, photos réduites et découpées en
 * zones agrandies. Sert au nouvel appel d'offres et au plan ajouté après coup (F-392). Un PDF trop
 * lourd, ou dont des pages sont laissées de côté, est réécrit plus léger (F-411, ADR 0580).
 */

const t = fr.pro.tenders;

/** Plans au plus dans un appel d'offres. */
export const MAX_PLANS = 10;
/** Poids d'un fichier envoyé tel quel. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Un dessin AutoCAD est lu sur l'ordinateur : son poids n'est pas celui d'un envoi. */
const MAX_DRAWING_BYTES = 60 * 1024 * 1024;
/** Pages de PDF en images que la base accepte tant qu'elle n'a pas la migration de F-392. */
const PAGE_IMAGES_BEFORE = 12;

export type DrawingResult = { pdf: File; info: string } | { error: string };

/** Genre d'un plan : dessin AutoCAD converti en PDF, PDF tel quel, photo réencodée en JPEG. */
export function planKind(file: { name: string; type?: string }): "drawing" | "pdf" | "jpg" | null {
  if (isDrawing(file)) return "drawing";
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (extension === "pdf" || file.type === "application/pdf") return "pdf";
  if (["jpg", "jpeg", "png"].includes(extension) || /^image\/(jpeg|png)$/.test(file.type ?? "")) {
    return "jpg";
  }
  return null;
}

/** Lit un dessin AutoCAD : pages, pièces mesurées, fichiers liés absents. */
export async function openPlanDrawing(file: File): Promise<DrawingResult> {
  if (file.size > MAX_DRAWING_BYTES) return { error: t.drop.drawing.errors.tooLarge };
  try {
    const answer = await readDrawing(file);
    if (!answer.ok) return { error: t.drop.drawing.errors[answer.code] };
    const { drawing } = answer;
    const pdf = drawingPdf(file, drawing);
    if (pdf.size > MAX_FILE_BYTES) return { error: t.drop.drawing.errors.tooHeavy };
    return {
      pdf,
      info: [
        t.drop.drawing.read(drawing.pages, drawing.rooms),
        ...(drawing.missing.length ? [t.drop.drawing.missing(drawing.missing)] : []),
      ].join(" "),
    };
  } catch {
    return { error: t.drop.drawing.errors.unreadable };
  }
}

type Tile = { path: string; col: number; row: number; cols: number; rows: number };
type Zone = { path: string; page: number; x: number; y: number; w: number; h: number };

/** Plan envoyé, tel que la base l'enregistre (`tenders.plan_files`). */
export type UploadedPlan = {
  path: string;
  name: string;
  tiles: Tile[];
  pages: { path: string; page: number }[];
  /** Nombre de pages du PDF : au-delà des images envoyées, elles sont lues sans détail. */
  pageCount?: number;
  symbolZones: Zone[];
};

/** Ce qui a été lu des fichiers dès leur dépôt. */
export type ReadyPlans = {
  drawing: (file: File) => Promise<DrawingResult> | undefined;
  pdf: (file: File) => Promise<PlanPdfInfo | null> | undefined;
};

/** Pages préparées avant l'envoi. */
export type PlanPreparation = { done: number; total: number };

export type PlanUpload =
  | { files: UploadedPlan[]; discard: () => Promise<void> }
  /** `error` : texte à montrer ; rien ne reste dans le dossier de l'entreprise. */
  | { error: string };

/** Envoie des plans dans le dossier privé de l'entreprise. */
export async function uploadPlans(
  artisanId: string,
  files: readonly File[],
  ready: ReadyPlans,
  onProgress?: (progress: PlanPreparation) => void,
): Promise<PlanUpload> {
  if (files.length === 0) return { error: t.plan.errors.files };
  const tooBig = (f: File) => {
    const kind = planKind(f);
    return kind !== "drawing" && f.size > (kind === "pdf" ? PLAN_SOURCE_MAX_BYTES : MAX_FILE_BYTES);
  };
  if (files.some(tooBig)) return { error: t.plan.errors.tooLarge };
  // Fichiers à envoyer : chaque dessin est remplacé par le PDF qui en est tiré.
  const plans: {
    kind: "pdf" | "jpg";
    body: File;
    name: string;
    exact: boolean;
    info: PlanPdfInfo | null;
  }[] = [];
  for (const file of files) {
    const kind = planKind(file);
    if (!kind) continue;
    if (kind === "jpg") {
      plans.push({ kind, body: file, name: file.name, exact: true, info: null });
    } else if (kind === "pdf") {
      const info = await (ready.pdf(file) ?? readPlanPdf(file));
      if (!info && (file.size > MAX_FILE_BYTES || (await isLockedPdf(file)))) {
        return { error: t.plan.errors.closed(file.name) };
      }
      plans.push({ kind, body: file, name: file.name, exact: false, info });
    } else {
      const drawing = await ready.drawing(file);
      if (!drawing || "error" in drawing) return { error: t.drop.drawing.remove(file.name) };
      plans.push({ kind: "pdf", body: drawing.pdf, name: file.name, exact: true, info: null });
    }
  }
  // Les photos sont réduites avant l'envoi : elles ne comptent pas dans le poids des PDF.
  const budgets = lightPlanBudgets(
    plans.map((p) => ({
      bytes: p.kind === "pdf" ? p.body.size : 0,
      pages: p.info?.kept.length ?? null,
      exact: p.exact,
      picked: p.info !== null && p.info.kept.length < p.info.pageCount,
    })),
  );

  const supabase = createClient();
  const sent: string[] = [];
  const discard = async () => {
    if (sent.length) await supabase.storage.from("tender-files").remove(sent);
  };
  // Fichiers déjà envoyés retirés : rien ne reste sans appel d'offres.
  const abort = async (error = t.errors.upload ?? ""): Promise<PlanUpload> => {
    await discard();
    return { error };
  };
  const send = async (kind: "pdf" | "jpg", body: Blob) => {
    const path = `${artisanId}/${crypto.randomUUID()}.${kind}`;
    const { error } = await supabase.storage.from("tender-files").upload(path, body, {
      contentType: kind === "pdf" ? "application/pdf" : "image/jpeg",
      upsert: false,
    });
    if (error) return null;
    sent.push(path);
    return path;
  };
  const sendZones = async (
    page: number,
    zones: { zone: { x: number; y: number; w: number; h: number }; blob: Blob }[],
  ) => {
    const out: Zone[] = [];
    for (const z of zones) {
      const path = await send("jpg", z.blob);
      if (!path) return null;
      out.push({ path, page, ...z.zone });
    }
    return out;
  };

  const { error: before } = await supabase.from("tenders").select("plan_files_read").limit(1);
  const pageImages = before ? PAGE_IMAGES_BEFORE : undefined;
  const uploaded: UploadedPlan[] = [];
  // Images de plan découpées en zones agrandies pour la seconde lecture des symboles (ADR 0338).
  let zoneImages = MAX_SYMBOL_ZONE_IMAGES;
  let tileBudget = MAX_TILES_PER_READING;
  let pdfBytes = 0;
  const progress: PlanPreparation = {
    done: 0,
    total: plans.reduce(
      (sum, { info }, i) =>
        sum +
        (budgets[i] != null
          ? (info?.kept.length ?? 0)
          : Math.min(info?.pageCount ?? 0, pageImages ?? MAX_PDF_PAGE_IMAGES)),
      0,
    ),
  };
  const onPage = () => {
    progress.done = Math.min(progress.total, progress.done + 1);
    onProgress?.({ ...progress });
  };
  for (const [index, { kind, body: file, name, info }] of plans.entries()) {
    if (kind === "pdf") {
      const budget = budgets[index] ?? null;
      const options = { zonePages: zoneImages, maxPages: pageImages, onPage };
      const light = budget !== null && info ? { pages: info.kept, budget } : null;
      let read = await pdfPageViews(file, { ...options, light });
      // Réécriture manquée : le fichier d'origine part tel quel, s'il n'est pas trop lourd.
      if (light && !read.pdf) {
        if (file.size > MAX_FILE_BYTES) return abort(t.plan.errors.closed(name));
        read = await pdfPageViews(file, options);
      }
      const { views, pageCount } = read;
      const body = read.pdf ?? file;
      pdfBytes += body.size;
      if (body.size > MAX_FILE_BYTES || pdfBytes > MAX_PLAN_BYTES) {
        return abort(t.plan.errors.tooLargeTogether);
      }
      const path = await send("pdf", body);
      if (!path) return abort();
      // Pages rendues en images (ADR 0328) : tracées et mesurées comme une photo.
      const pages: UploadedPlan["pages"] = [];
      const symbolZones: Zone[] = [];
      zoneImages -= views.filter((v) => v.zones.length).length;
      for (const view of views) {
        const pagePath = await send("jpg", view.blob);
        if (!pagePath) return abort();
        pages.push({ path: pagePath, page: view.page });
        const zones = await sendZones(view.page, view.zones);
        if (!zones) return abort();
        symbolZones.push(...zones);
      }
      uploaded.push({
        path,
        name: name.slice(0, 200),
        tiles: [],
        pages,
        ...(pageCount ? { pageCount } : {}),
        symbolZones,
      });
      continue;
    }
    // Photo : vue d'ensemble, puis zones agrandies lues en haute définition (ADR 0325).
    let views;
    try {
      views = await planViews(file);
    } catch {
      return abort();
    }
    const [overview, ...zones] = views;
    const path = overview ? await send("jpg", overview.blob) : null;
    if (!path) return abort();
    const tiles: Tile[] = [];
    // Zones au plus par lecture : au-delà, les plans suivants gardent leur vue d'ensemble.
    if (zones.length <= tileBudget) {
      for (const zone of zones) {
        const tilePath = zone.tile ? await send("jpg", zone.blob) : null;
        if (!tilePath || !zone.tile) return abort();
        tiles.push({ path: tilePath, ...zone.tile });
      }
      tileBudget -= zones.length;
    }
    let symbolZones: Zone[] = [];
    if (zoneImages > 0) {
      const read = await sendZones(1, await photoSymbolZones(file));
      if (!read) return abort();
      if (read.length) zoneImages--;
      symbolZones = read;
    }
    uploaded.push({ path, name: name.slice(0, 200), tiles, pages: [], symbolZones });
  }
  return { files: uploaded, discard };
}
