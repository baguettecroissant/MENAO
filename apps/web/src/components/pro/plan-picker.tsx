"use client";

import { DraftingCompass, Image as ImageIcon, Loader2, Map as MapIcon } from "lucide-react";
import { useId, useState } from "react";
import { DropZone, FileItem, sizeLabel } from "@/components/pro/file-drop";
import { PlanPagesDrawer } from "@/components/pro/plan-pages";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { type PlanPdfInfo, readPlanPdf } from "@/lib/upload/plan-pdf";
import { isZip, openZip, type OpenZip } from "@/lib/upload/plan-zip";
import {
  type DrawingResult,
  openPlanDrawing,
  planKind,
  type ReadyPlans,
} from "@/lib/upload/plan-upload";

const t = fr.pro.tenders;

/** Lecture d'un dessin lancée au dépôt ; `result` une fois finie. */
type DrawingState = { reading: Promise<DrawingResult>; result?: DrawingResult };
/** Ouverture d'un PDF lancée au dépôt ; `info` une fois finie, null s'il ne s'ouvre pas. */
type PdfState = { reading: Promise<PlanPdfInfo | null>; info?: PlanPdfInfo | null };

/** ZIP déposé : ce qui en a été pris, et les fichiers qu'il peut encore donner. */
type ZipState = { file: File; taken: number; rest: string[]; zip: OpenZip };

/** À partir de là, l'artisan peut choisir les pages à lire. */
const PAGES_TO_CHOOSE = 8;

/**
 * Plans choisis avant l'envoi : `max` au plus. Un dessin AutoCAD est lu dès son dépôt, l'artisan
 * voit tout de suite ce qu'il contient. Un PDF est ouvert aussi : un gros dossier dit ses pages, et
 * lesquelles sont gardées (F-411, ADR 0580). D'un ZIP, MENAO prend les plans et montre le reste.
 */
export function usePlanPicker(max: number) {
  const [files, setFiles] = useState<File[]>([]);
  const [drawings, setDrawings] = useState<ReadonlyMap<File, DrawingState>>(new Map());
  const [pdfs, setPdfs] = useState<ReadonlyMap<File, PdfState>>(new Map());
  const [zips, setZips] = useState<ZipState[]>([]);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openDrawing(file: File) {
    const reading = openPlanDrawing(file);
    setDrawings((map) => new Map(map).set(file, { reading }));
    const result = await reading;
    setDrawings((map) => new Map(map).set(file, { reading, result }));
  }

  async function openPlan(file: File) {
    const reading = readPlanPdf(file);
    setPdfs((map) => new Map(map).set(file, { reading }));
    const info = await reading;
    // Pages déjà choisies pendant l'ouverture d'un autre fichier : jamais écrasées.
    setPdfs((map) => (map.get(file)?.info ? map : new Map(map).set(file, { reading, info })));
  }

  function keep(file: File, info: PlanPdfInfo) {
    setPdfs((map) => new Map(map).set(file, { reading: Promise.resolve(info), info }));
  }

  async function add(added: File[]) {
    setError(null);
    addPlans(added.filter((f) => !isZip(f)));
    let room = max - files.length - added.filter((f) => !isZip(f) && planKind(f)).length;
    for (const file of added.filter(isZip)) {
      setOpening(true);
      room -= await addZip(file, Math.max(0, room));
      setOpening(false);
    }
  }

  /** Prend les plans d'un ZIP, dans la limite des places ; rend leur nombre. */
  async function addZip(file: File, room: number): Promise<number> {
    const zip = await openZip(file);
    if (!zip) {
      setError(t.drop.zip.closed);
      return 0;
    }
    const wanted = zip.plans.slice(0, room);
    const taken = (await Promise.all(wanted.map(zip.extract))).filter((f) => f !== null);
    addPlans(taken);
    const more = [...zip.plans.slice(room), ...zip.twins, ...zip.others, ...zip.dpgf, ...zip.cctp];
    const rest = more.filter((path) => planKind({ name: path }));
    setZips((list) => [...list, { file, taken: taken.length, rest, zip }]);
    return taken.length;
  }

  /** Ajoute un fichier que MENAO avait laissé dans le ZIP. */
  async function addFromZip(state: ZipState, path: string) {
    setError(null);
    if (files.length >= max) return setError(t.plan.errors.tooMany);
    const file = await state.zip.extract(path);
    if (!file) return setError(t.drop.zip.closed);
    addPlans([file]);
    setZips((list) =>
      list.map((z) => (z.zip === state.zip ? { ...z, rest: z.rest.filter((p) => p !== path) } : z)),
    );
  }

  function addPlans(added: File[]) {
    if (added.length === 0) return;
    const valid = added.filter((f) => planKind(f));
    if (valid.length < added.length) setError(t.plan.errors.files);
    setFiles((current) => [...current, ...valid].slice(0, max));
    if (files.length + valid.length > max) setError(t.plan.errors.tooMany);
    for (const file of valid.slice(0, max - files.length)) {
      const kind = planKind(file);
      if (kind === "drawing") void openDrawing(file);
      if (kind === "pdf") void openPlan(file);
    }
  }

  /** Ce que l'envoi reprend des fichiers déjà lus. */
  const ready: ReadyPlans = {
    drawing: (file) => drawings.get(file)?.reading,
    pdf: (file) => pdfs.get(file)?.reading,
  };

  return {
    files,
    add,
    remove: (index: number) => setFiles((list) => list.filter((_, i) => i !== index)),
    clear: () => {
      setFiles([]);
      setZips([]);
    },
    zips,
    opening,
    addFromZip,
    drawing: (file: File) => drawings.get(file),
    pdf: (file: File) => pdfs.get(file),
    keep,
    ready,
    error,
    setError,
  };
}

/** Plans choisis, ce que chacun contient, et la zone de dépôt. */
export function PlanPicker({
  picker,
  onZip,
  onUseDpgf,
}: {
  picker: ReturnType<typeof usePlanPicker>;
  onZip?: (zip: File) => void;
  /** Un ZIP contient aussi un DPGF : l'artisan gagne à partir de lui. */
  onUseDpgf?: (zip: File) => void;
}) {
  const id = useId();
  const { files } = picker;
  const [choosing, setChoosing] = useState<File | null>(null);
  const chosenInfo = choosing && picker.pdf(choosing)?.info;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{t.plan.files}</span>
      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((file, i) => {
            const kind = planKind(file);
            const drawing = picker.drawing(file)?.result;
            const pdf = kind === "pdf" ? picker.pdf(file) : undefined;
            const reading =
              (kind === "drawing" && !drawing) || (kind === "pdf" && pdf?.info === undefined);
            const failed = (drawing !== undefined && "error" in drawing) || pdf?.info === null;
            const long = pdf?.info && pdf.info.pageCount > PAGES_TO_CHOOSE ? pdf.info : null;
            const info =
              kind === "pdf"
                ? pdfInfo(file, pdf?.info)
                : reading
                  ? t.drop.drawing.reading
                  : drawing
                    ? "error" in drawing
                      ? drawing.error
                      : drawing.info
                    : t.drop.photo;
            return (
              <FileItem
                key={`${file.name}-${i}`}
                icon={
                  reading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : kind === "drawing" ? (
                    <DraftingCompass className="size-4" />
                  ) : kind === "pdf" ? (
                    <MapIcon className="size-4" />
                  ) : (
                    <ImageIcon className="size-4" />
                  )
                }
                name={file.name}
                info={info}
                warn={failed || kind === "jpg" || pdf?.info?.scanned}
                onRemove={() => picker.remove(i)}
                removeLabel={t.drop.remove(file.name)}
                action={
                  long && (
                    <button
                      type="button"
                      onClick={() => setChoosing(file)}
                      className="inline-flex min-h-8 items-center self-start text-xs font-semibold text-primary-strong hover:underline"
                    >
                      {t.drop.pdf.choose}
                    </button>
                  )
                }
              />
            );
          })}
        </ul>
      )}
      <DropZone
        id={`${id}-plans`}
        label={t.plan.files}
        multiple
        accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,.zip,application/pdf,image/jpeg,image/png,application/zip"
        title={
          picker.opening ? t.drop.zip.opening : files.length ? t.drop.addPlan : t.drop.choosePlans
        }
        hint={t.drop.plansHint}
        onFiles={(added) => {
          const zip = added.find(isZip);
          if (zip) onZip?.(zip);
          void picker.add(added);
        }}
      />
      {picker.zips.map((state, i) => (
        <ZipContent
          key={`${state.file.name}-${i}`}
          state={state}
          onUseDpgf={onUseDpgf}
          onAdd={picker.addFromZip}
        />
      ))}
      {choosing && chosenInfo && (
        <PlanPagesDrawer
          file={choosing}
          info={chosenInfo}
          onClose={() => setChoosing(null)}
          onKeep={(kept) => {
            picker.keep(choosing, { ...chosenInfo, kept, suggested: false });
            setChoosing(null);
          }}
        />
      )}
    </div>
  );
}

/** Ce que MENAO a pris d'un ZIP, et ce qu'il y a laissé. */
function ZipContent({
  state,
  onUseDpgf,
  onAdd,
}: {
  state: ZipState;
  onUseDpgf?: (zip: File) => void;
  onAdd: (state: ZipState, path: string) => Promise<void>;
}) {
  const z = t.drop.zip;
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <p>{state.taken ? z.plans(state.taken, state.file.name) : z.noPlans}</p>
      {onUseDpgf && state.zip.dpgf[0] && (
        <div className="my-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-input bg-primary-soft px-3.5 py-3 text-foreground">
          <p className="min-w-0 flex-1 basis-64 break-words">
            {state.zip.dpgf.length > 1
              ? z.dpgfsToo(state.zip.dpgf.length)
              : z.dpgfToo(state.zip.dpgf[0].split("/").at(-1) ?? "")}
          </p>
          <Button type="button" size="sm" block={false} onClick={() => onUseDpgf(state.file)}>
            {z.useDpgf}
          </Button>
        </div>
      )}
      {state.rest.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-primary-strong">
            {z.rest(state.rest.length)}
          </summary>
          <ul className="mt-1.5 flex flex-col divide-y divide-border rounded-input border border-border bg-surface">
            {state.rest.map((path) => (
              <li key={path} className="flex items-center justify-between gap-3 px-3.5 py-1.5">
                <span className="min-w-0 truncate text-foreground">{path.split("/").at(-1)}</span>
                <button
                  type="button"
                  aria-label={z.addNamed(path.split("/").at(-1) ?? path)}
                  onClick={() => void onAdd(state, path)}
                  className="min-h-9 shrink-0 font-semibold text-primary-strong hover:underline"
                >
                  {z.add}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Ce qu'on dit d'un PDF : ses pages quand il y en a beaucoup, et celles qui sont gardées. */
function pdfInfo(file: File, info: PlanPdfInfo | null | undefined): string {
  const size = sizeLabel(file.size);
  if (info === undefined) return t.drop.pdf.reading;
  if (info === null) return t.drop.pdf.closed;
  const { pageCount, kept, scanned } = info;
  if (kept.length < pageCount) return t.drop.pdf.kept(kept.length, pageCount, size);
  if (pageCount > PAGES_TO_CHOOSE) return t.drop.pdf.info(pageCount, size);
  return `${scanned ? t.drop.pdf.scanned : t.drop.pdfPlan} · ${size}`;
}
